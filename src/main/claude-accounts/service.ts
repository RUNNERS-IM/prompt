import type {
  ClaudeAccountSignIn,
  ClaudeRateLimitAccountsState,
  ClaudeSignInRequest
} from '../../shared/managed-account-types'
import { ClaudeAccountRegistration } from './claude-account-registration'
import {
  ClaudeAccountSelection,
  type ClaudeAccountRuntime,
  type ClaudeAccountStore,
  type ClaudeAccountUsage
} from './claude-account-selection'
import { runClaudeCommandProcess } from './claude-command-process'
import { runClaudeLoginSession } from './claude-login-session'
import { runClaudePastedCodeLogin } from './claude-pasted-code-login'
import type { HostAccountSignInChannel } from '../../shared/host-account-sign-in-types'
import type { ClaudeRuntimeAuthService } from './runtime-auth-service'
import type { ClaudeAccountSelectionTarget } from './runtime-selection'
import { appendClaudeAccountSwitchLog } from '../observability/claude-account-switch-log'
import type { ClaudeAccountSwitchReason } from '../../shared/claude-account-switch-log-types'

/**
 * 한도 자동 바꾸기는 앞 바꾸기가 끝난 뒤 이만큼 지나야 다시 한다. 바꾸는 중이거나 막 바꾼 뒤에
 * 옛 계정 세션의 한도 보고로 또 바꾸면 두 계정을 오가며 세션이 계속 끊겼다(2026-12-06 m1-max-1,
 * 2026-12-10 사용자: 「바꾸는 와중에도 뭔가 또 바꾸거나 하면 에러나고」).
 */
export const CLAUDE_AUTO_SWITCH_COOLDOWN_MS = 10 * 60_000

export const CLAUDE_AUTO_SWITCH_BUSY_MESSAGE =
  'Another Claude account switch is still in progress or just finished.'

export type ClaudeAccountSelectOptions = {
  reason?: ClaudeAccountSwitchReason
  /** 한도 자동일 때: 새 계정의 사용량을 이 시각에 읽어 로그인이 살아 있음을 확인했다. */
  loginCheckedAt?: number | null
}

export class ClaudeAccountService {
  private mutationQueue: Promise<unknown> = Promise.resolve()
  private cancelPendingClaudeLogin: (() => boolean) | null = null
  private pendingSignInLink: Promise<string | null> | null = null
  private openWslSignInLink: ((signInLink: string) => void) | null = null
  private readonly selection: ClaudeAccountSelection
  private readonly registration: ClaudeAccountRegistration
  private switching = 0
  private lastSwitchAt = 0

  constructor(
    store: ClaudeAccountStore,
    rateLimits: ClaudeAccountUsage,
    private readonly runtimeAuth: ClaudeAccountRuntime &
      Pick<ClaudeRuntimeAuthService, 'getRuntimeConfigDir'>,
    private readonly runLoginCommand = runClaudeCommandProcess
  ) {
    this.selection = new ClaudeAccountSelection(store, rateLimits, runtimeAuth)
    this.registration = new ClaudeAccountRegistration({
      store,
      rateLimits,
      runtimeAuth,
      selection: this.selection
    })
  }

  listAccounts(): ClaudeRateLimitAccountsState {
    return this.selection.list()
  }

  addAccount(
    target: ClaudeAccountSelectionTarget = {},
    copyLink = false
  ): Promise<ClaudeRateLimitAccountsState> {
    return this.signInHidden({ runtime: target.runtime, wslDistro: target.wslDistro }, copyLink)
  }

  reauthenticateAccount(
    accountId: string,
    copyLink = false
  ): Promise<ClaudeRateLimitAccountsState> {
    return this.signInHidden({ accountId }, copyLink)
  }

  addAccountWithPastedCode(
    channel: HostAccountSignInChannel
  ): Promise<ClaudeRateLimitAccountsState> {
    this.supersedePendingLogin()
    return this.serializeMutation(() =>
      this.registration.signIn({ runtime: 'host' }, (folder) =>
        runClaudePastedCodeLogin(folder, this.runLoginCommand, channel, (cancel) => {
          this.cancelPendingClaudeLogin = cancel
        })
      )
    )
  }

  waitForSignInLink(): Promise<string | null> {
    return this.pendingSignInLink ?? Promise.resolve(null)
  }

  cancelPendingLogin(): boolean {
    return this.cancelPendingClaudeLogin?.() ?? false
  }

  /** The desktop supplies an opener; orcad leaves this unset. */
  setWslSignInLinkOpener(opener: ((signInLink: string) => void) | null): void {
    this.openWslSignInLink = opener
  }

  beginSignIn(request: ClaudeSignInRequest = {}): Promise<ClaudeAccountSignIn> {
    return this.serializeMutation(() => this.registration.begin(request))
  }

  finishSignIn(
    signIn: Omit<ClaudeAccountSignIn, 'configDir'>
  ): Promise<ClaudeRateLimitAccountsState> {
    return this.serializeMutation(() => this.registration.finish(signIn))
  }

  /** Preserve saved accounts when cancelling sign-in. */
  cancelSignIn(signIn: Omit<ClaudeAccountSignIn, 'configDir'>): Promise<void> {
    return this.serializeMutation(() => this.registration.cancel(signIn))
  }

  forgetDuplicate(accountId: string): Promise<ClaudeRateLimitAccountsState> {
    return this.serializeMutation(() => this.selection.forgetDuplicate(accountId))
  }

  removeAccount(accountId: string): Promise<ClaudeRateLimitAccountsState> {
    this.supersedePendingLogin()
    return this.serializeMutation(() => this.selection.remove(accountId))
  }

  selectAccount(
    accountId: string | null,
    options: ClaudeAccountSelectOptions = {}
  ): Promise<ClaudeRateLimitAccountsState> {
    return this.selectWithLog(accountId, undefined, options)
  }

  selectAccountForTarget(
    accountId: string | null,
    target?: ClaudeAccountSelectionTarget,
    options: ClaudeAccountSelectOptions = {}
  ): Promise<ClaudeRateLimitAccountsState> {
    return this.selectWithLog(accountId, target, options)
  }

  /** 바꾸기 하나: 잠금을 보고, 바꾸고, 결과를 기록 파일에 한 줄 남긴다. */
  private selectWithLog(
    accountId: string | null,
    target: ClaudeAccountSelectionTarget | undefined,
    options: ClaudeAccountSelectOptions,
    now: () => number = Date.now
  ): Promise<ClaudeRateLimitAccountsState> {
    const reason = options.reason ?? 'manual'
    const before = this.selection.list()
    const fromAccountId =
      target?.runtime === 'wsl'
        ? null
        : (before.activeAccountIdsByRuntime?.host ?? before.activeAccountId ?? null)
    const base = {
      reason,
      fromAccountId,
      toAccountId: accountId,
      fromEmail: emailOf(before, fromAccountId),
      toEmail: emailOf(before, accountId),
      ...(options.loginCheckedAt !== undefined ? { loginCheckedAt: options.loginCheckedAt } : {})
    }
    if (
      reason === 'auto-limit' &&
      (this.switching > 0 || now() - this.lastSwitchAt < CLAUDE_AUTO_SWITCH_COOLDOWN_MS)
    ) {
      appendClaudeAccountSwitchLog({ event: 'switch-refused', ...base, error: 'busy' })
      return Promise.reject(new Error(CLAUDE_AUTO_SWITCH_BUSY_MESSAGE))
    }
    this.supersedePendingLogin()
    this.switching += 1
    return this.serializeMutation(() => this.selection.select(accountId, target)).then(
      (after) => {
        this.switching -= 1
        this.lastSwitchAt = now()
        appendClaudeAccountSwitchLog({ event: 'switch', ...base })
        return after
      },
      (error: unknown) => {
        this.switching -= 1
        appendClaudeAccountSwitchLog({
          event: 'switch-failed',
          ...base,
          error: error instanceof Error ? error.message : String(error)
        })
        throw error
      }
    )
  }

  getRuntimeConfigDir(target?: ClaudeAccountSelectionTarget): string {
    return this.runtimeAuth.getRuntimeConfigDir(target)
  }

  private signInHidden(
    request: ClaudeSignInRequest,
    copyLink: boolean
  ): Promise<ClaudeRateLimitAccountsState> {
    this.supersedePendingLogin()
    // Expose the link promise before queueing so the renderer can request it immediately.
    const signInLink = copyLink ? Promise.withResolvers<string | null>() : null
    this.pendingSignInLink = signInLink?.promise ?? null
    return this.serializeMutation(async () => {
      try {
        return await this.registration.signIn(request, (folder) =>
          runClaudeLoginSession(
            folder,
            {
              runCommand: this.runLoginCommand,
              setCancel: (cancel) => {
                this.cancelPendingClaudeLogin = cancel
              },
              openWslSignInLink: this.openWslSignInLink
            },
            signInLink?.resolve
          )
        )
      } finally {
        signInLink?.resolve(null)
        if (signInLink && this.pendingSignInLink === signInLink.promise) {
          this.pendingSignInLink = null
        }
      }
    })
  }

  // User actions cancel before queueing because the pending login holds the queue slot.
  private supersedePendingLogin(): void {
    if (this.cancelPendingLogin()) {
      console.info(
        '[claude-accounts] Cancelled a pending Claude login superseded by a new request.'
      )
    }
  }

  private serializeMutation<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.mutationQueue.then(operation, operation)
    this.mutationQueue = next.catch(() => {})
    return next
  }
}

function emailOf(state: ClaudeRateLimitAccountsState, accountId: string | null): string | null {
  if (accountId === null) {
    return state.systemDefaultEmail ?? null
  }
  return state.accounts.find((account) => account.id === accountId)?.email ?? null
}
