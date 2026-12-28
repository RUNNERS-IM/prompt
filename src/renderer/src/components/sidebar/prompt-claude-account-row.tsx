import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { cn } from '@/lib/utils'
import { translate } from '@/i18n/i18n'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { isActiveSystemDefaultTwin } from '@/lib/claude-account-label'
import { handleRunningClaudeSessionsAfterSwitch } from '@/lib/claude-account-switch-sessions'
import { signInToClaudeAccount } from '@/lib/claude-account-sign-in'
import type { ClaudeRateLimitAccountsState } from '../../../../shared/managed-account-types'
import type { ProviderRateLimits } from '../../../../shared/rate-limit-types'
import { normalizeUsagePercentageDisplay } from '../../../../shared/usage-percentage-display'
import { getProviderAccountActiveIdForView } from '../settings/provider-account-visibility'
import { getClaudeAccountErrorDescription } from '../settings/accounts-pane-action-errors'
import { getClaudeAccountSyncKey } from '../status-bar/provider-account-sync-key'
import { formatBareUsagePercentage } from '../status-bar/usage-percentage-label'
import { ClaudeIcon } from '../status-bar/icons'
import { describeClaudeAccountChip } from './prompt-claude-account-chip-state'
import { AccountUsage } from './prompt-claude-account-usage'
import { PromptClaudeOldAccountHint } from './prompt-claude-old-account-hint'

const HOST_VIEW = { runtime: 'host' } as const
const EMPTY: ClaudeRateLimitAccountsState = {
  accounts: [],
  activeAccountId: null,
  activeAccountIdsByRuntime: { host: null, wsl: {} }
}

/**
 * 이 맥의 Claude 계정과 사용량을 컴퓨터 줄에서 연다.
 */
export function PromptClaudeAccountRow(): React.JSX.Element | null {
  const [accounts, setAccounts] = useState<ClaudeRateLimitAccountsState>(EMPTY)
  const [loaded, setLoaded] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const navigatingToSettings = useRef(false)
  const syncKey = useAppStore((s) => getClaudeAccountSyncKey(s.settings))
  const activeUsage = useAppStore((s) =>
    s.rateLimits.claudeTarget.runtime === 'host' ? s.rateLimits.claude : null
  )
  const inactiveUsage = useAppStore((s) => s.rateLimits.inactiveClaudeAccounts)
  const display = normalizeUsagePercentageDisplay(useAppStore((s) => s.usagePercentageDisplay))
  const api = window.api?.claudeAccounts

  const load = useCallback(() => {
    const api = window.api?.claudeAccounts
    if (!api) {
      return
    }
    void api
      .list()
      .then((next) => {
        setAccounts(next)
        setLoaded(true)
      })
      .catch((error: unknown) => console.error('Failed to load Claude accounts:', error))
  }, [])

  useEffect(load, [load, syncKey])

  if (!api) {
    return null
  }
  const activeId = getProviderAccountActiveIdForView(accounts, HOST_VIEW)
  const hostAccounts = accounts.accounts.filter(
    (account) =>
      account.managedAuthRuntime !== 'wsl' &&
      !isActiveSystemDefaultTwin(account, accounts, activeId)
  )
  const activeAccount = hostAccounts.find((account) => account.id === activeId)
  const activeLabel =
    activeAccount?.email ??
    accounts.systemDefaultEmail ??
    translate('prompt.login.unknown', 'This Mac sign-in (email unknown)')
  const chip = describeClaudeAccountChip({
    loaded,
    signedIn: Boolean(
      hostAccounts.some((account) => !account.needsSignIn) ||
      activeAccount?.needsSignIn ||
      accounts.systemDefaultEmail ||
      activeUsage?.status === 'ok'
    ),
    expired: Boolean(activeAccount?.needsSignIn),
    limits: activeUsage
  })
  const weekly = chip.weekly === null ? '—' : formatBareUsagePercentage(chip.weekly, display)
  const session = chip.session === null ? '—' : formatBareUsagePercentage(chip.session, display)
  const title = translate('prompt.claudeAccount.title', 'Claude account')
  const signIn = translate('prompt.claudeAccount.chipSignIn', 'Sign in')
  const status = {
    'signed-out': signIn,
    expired: translate('prompt.claudeAccount.chipExpired', 'Sign-in expired'),
    limited: translate('prompt.claudeAccount.chipLimited', 'Weekly limit reached'),
    unknown: translate('prompt.claudeAccount.chipUnknown', 'Usage could not be read'),
    normal: translate('prompt.claudeAccount.chipWeeklyUsed', 'Weekly usage {{percent}}', {
      percent: chip.weekly === null ? '—' : formatBareUsagePercentage(chip.weekly, 'used')
    })
  }[chip.kind]
  const warning = chip.kind === 'expired' || chip.kind === 'limited'

  const usageFor = (accountId: string): ProviderRateLimits | null =>
    accountId === activeId
      ? activeUsage
      : (inactiveUsage.find((entry) => entry.accountId === accountId)?.rateLimits ?? null)

  const choose = async (accountId: string | null): Promise<void> => {
    const store = useAppStore.getState()
    setSwitching(true)
    try {
      const next = await api.select({ accountId, runtime: 'host', wslDistro: null })
      setAccounts(next)
      await store.fetchSettings()
      void handleRunningClaudeSessionsAfterSwitch({
        owner: { kind: 'local' },
        target: HOST_VIEW,
        before: { state: accounts, accountId: activeId },
        after: { state: next, accountId: getProviderAccountActiveIdForView(next, HOST_VIEW) }
      })
    } catch (error) {
      toast.error(
        translate(
          'auto.components.settings.AccountsPane.2743cdc0af',
          'Claude account update failed.'
        ),
        { description: getClaudeAccountErrorDescription(error) }
      )
    } finally {
      setSwitching(false)
    }
  }

  const forgetDuplicate = async (accountId: string): Promise<void> => {
    if (!api.forgetDuplicate || switching) {
      return
    }
    setSwitching(true)
    try {
      setAccounts(await api.forgetDuplicate({ accountId }))
      await useAppStore.getState().fetchSettings()
    } catch (error) {
      toast.error(
        translate(
          'auto.components.settings.AccountsPane.2743cdc0af',
          'Claude account update failed.'
        ),
        { description: getClaudeAccountErrorDescription(error) }
      )
    } finally {
      setSwitching(false)
    }
  }

  const openManage = (): void => {
    // Settings takes focus itself; handing it back to the terminal would pull it away again.
    navigatingToSettings.current = true
    const store = useAppStore.getState()
    store.openSettingsTarget({ pane: 'prompt-account', repoId: null, sectionId: 'accounts-claude' })
    store.openSettingsPage()
  }

  return (
    <>
      <DropdownMenu
        open={menuOpen}
        onOpenChange={(open) => {
          setMenuOpen(open)
          if (open) {
            navigatingToSettings.current = false
            load()
            void useAppStore.getState().fetchInactiveClaudeAccountUsage()
          }
        }}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <button
                ref={trigger}
                type="button"
                className={cn(
                  'z-10 col-start-2 row-start-1 inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-worktree-sidebar-border px-1.5 py-0.5 text-2xs tabular-nums focus-visible:outline-2 focus-visible:outline-ring',
                  'transition-colors hover:bg-worktree-sidebar-foreground/8 data-[state=open]:bg-worktree-sidebar-foreground/8',
                  warning ? 'text-red-500' : 'text-worktree-sidebar-foreground/70'
                )}
                aria-label={translate('prompt.claudeAccount.chipLabel', '{{account}}, {{status}}', {
                  account: title,
                  status
                })}
                data-prompt-claude-account-trigger=""
                data-account-status={chip.kind}
              >
                {chip.kind === 'signed-out' ? (
                  signIn
                ) : (
                  <>
                    <span aria-hidden>
                      <ClaudeIcon size={12} />
                    </span>
                    {weekly}
                  </>
                )}
              </button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          {!menuOpen ? (
            <TooltipContent
              side="top"
              sideOffset={6}
              showArrow={false}
              className="max-w-64 text-wrap"
            >
              <span className="block break-all">{activeLabel}</span>
              <span className="block">
                {translate(
                  'prompt.claudeAccount.chipUsage',
                  'Weekly {{weekly}} · 5 hours {{session}}',
                  { weekly, session }
                )}
              </span>
              {chip.kind !== 'normal' ? <span className="block">{status}</span> : null}
            </TooltipContent>
          ) : null}
        </Tooltip>
        <DropdownMenuContent
          align="end"
          side="top"
          sideOffset={4}
          className="w-80"
          data-prompt-claude-account-menu=""
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (!navigatingToSettings.current) {
              trigger.current?.focus()
            }
          }}
        >
          <DropdownMenuLabel>
            {translate('prompt.claudeAccount.title', 'Claude account')}
          </DropdownMenuLabel>
          <div className="max-h-96 overflow-y-auto scrollbar-sleek">
            {!hostAccounts.some(
              (a) => a.id === activeId && isActiveSystemDefaultTwin(a, accounts, null)
            ) && (
              <DropdownMenuItem
                disabled={switching || activeId === null}
                onSelect={(e) => {
                  e.preventDefault()
                  void choose(null)
                }}
                data-prompt-claude-account-row="local"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate">
                      {accounts.systemDefaultEmail ||
                        translate('prompt.login.unknown', 'This Mac sign-in (email unknown)')}
                    </span>
                    {activeId === null
                      ? translate('prompt.login.inUse', 'In use')
                      : translate('prompt.login.switch', 'Use this account')}
                  </div>
                  <AccountUsage accountId={null} limits={activeId === null ? activeUsage : null} />
                </div>
              </DropdownMenuItem>
            )}
            {hostAccounts.map((account) => {
              const active = account.id === activeId
              if (account.duplicateOf) {
                return (
                  <DropdownMenuItem
                    key={account.id}
                    disabled={switching || !api.forgetDuplicate}
                    data-prompt-claude-account-row={account.id}
                    className="items-center"
                    onSelect={(event) => {
                      event.preventDefault()
                      void forgetDuplicate(account.id)
                    }}
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[13px]">{account.email}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {translate(
                          'prompt.claudeAccount.duplicate',
                          'This account is already listed'
                        )}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-medium underline">
                      {translate('prompt.claudeAccount.forgetDuplicate', 'Remove from list')}
                    </span>
                  </DropdownMenuItem>
                )
              }
              return (
                <DropdownMenuItem
                  key={account.id}
                  disabled={switching || (active && !account.needsSignIn)}
                  className={cn(
                    'items-start data-[disabled]:opacity-100',
                    active && 'bg-black/6 dark:bg-white/10'
                  )}
                  data-prompt-claude-account-row={account.id}
                  onSelect={(event) => {
                    event.preventDefault()
                    if (account.needsSignIn) {
                      void signInToClaudeAccount(account.id).then((ok) => ok && load())
                    } else if (!active) {
                      void choose(account.id)
                    }
                  }}
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-[13px]">{account.email}</span>
                      {active ? (
                        <span className="shrink-0 text-[10px] font-medium text-muted-foreground">
                          {translate('prompt.login.inUse', 'In use')}
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">
                          {translate('prompt.login.switch', 'Use this account')}
                        </span>
                      )}
                    </div>
                    {account.needsSignIn ? (
                      <span className="text-[11px] leading-4 text-muted-foreground">
                        {translate('prompt.claudeAccount.signInAgain', 'Sign in again to use it')}
                      </span>
                    ) : (
                      <AccountUsage accountId={account.id} limits={usageFor(account.id)} />
                    )}
                  </div>
                  {active ? (
                    <Check className="mt-0.5 size-3.5 text-foreground" strokeWidth={1.5} />
                  ) : (
                    <span aria-hidden className="size-3.5" />
                  )}
                </DropdownMenuItem>
              )
            })}
          </div>
          {/* Why spacing, not a rule: the product avoids divider lines between groups. */}
          <DropdownMenuItem
            onSelect={openManage}
            data-prompt-claude-account-action="manage"
            className="mt-2"
          >
            {translate('prompt.claudeAccount.manage', 'Add or manage accounts…')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <PromptClaudeOldAccountHint accounts={accounts} activeId={activeId} />
    </>
  )
}
