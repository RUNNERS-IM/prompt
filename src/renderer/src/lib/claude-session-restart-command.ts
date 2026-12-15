import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { makePaneKey } from '../../../shared/stable-pane-id'
import { isClaudeWaitingForUser } from '../../../shared/claude-interactive-wait'
import { useAppStore } from '@/store'
import { getProviderAccountActiveIdForView } from '@/components/settings/provider-account-visibility'
import type { ClaudeRateLimitAccountsState } from '../../../shared/managed-account-types'
import type {
  PromptClaudeRestartOutcome,
  PromptClaudeRestartRequest,
  PromptClaudeRestartResult
} from '../../../shared/prompt-claude-login-sync'
import { resolveAgentAccountRestartResumeStartup } from './agent-account-restart-startup'
import { getClaudeAccountLabel } from './claude-account-label'
import {
  fillClaudePaneSessionsFromProcesses,
  recentClaudeProcessPanes
} from './claude-running-session-fill'
import { queueClaudeRestartsWithContinue } from './claude-account-switch-restart'
import { getClaudeResumeFailures, retryClaudeResume } from './claude-resume-failure'
import { isClaudePaneOnAccount, resolveClaudePaneFolder } from './claude-pane-account-folder'
import {
  claudeLaunchAccountId,
  localClaudePanes,
  type ClaudeSessionMoveCandidate,
  type LocalClaudePane
} from './claude-session-account-move'
import { chooseCopyInAccountMismatchPicker } from './claude-account-mismatch-answer'
import {
  accountMismatchPickerHold,
  claudeContinueLine,
  findClaudeSessionsStoppedAtUsageLimit,
  isHeldAtUsageLimitPicker,
  sendContinueWhenReady
} from './claude-usage-limit-sessions'

const HOST_VIEW = { runtime: 'host' } as const

type Decision = { outcome: PromptClaudeRestartOutcome; reason?: string; primaryName?: string }

function toCandidate(pane: LocalClaudePane): ClaudeSessionMoveCandidate {
  return { ptyId: pane.ptyId, worktreeId: pane.worktreeId, tabId: pane.tabId, leafId: pane.leafId }
}

/**
 * Sort each session by what moves it onto the selected account: a session already on that login
 * only needs the continue line, while one on another account folder, or held by the limit picker,
 * must restart there.
 */
function decide(
  pane: LocalClaudePane,
  stopped: boolean,
  host: ClaudeRateLimitAccountsState,
  launchAccountId: string | null,
  restartLimited: boolean
): Decision {
  // 계정 확인 창: 창의 로그인 계정이 고른 계정이면 그 자리에서 「Copy to … and continue」, 아니면 고른 계정으로 다시 연다.
  const accountPicker = accountMismatchPickerHold(pane.ptyId)
  if (accountPicker) {
    const selectedEmail =
      launchAccountId === null
        ? host.systemDefaultEmail
        : host.accounts.find((account) => account.id === launchAccountId)?.email
    if (selectedEmail?.toLowerCase() === accountPicker.copyTo.toLowerCase()) {
      return { outcome: 'continued', reason: 'account-picker' }
    }
  }
  const folder = resolveClaudePaneFolder(
    pane.transcriptPath,
    useAppStore.getState().settings?.claudeManagedAccounts ?? [],
    host,
    pane.runningConfigDir
  )
  // An unread folder can still move when the usage limit stopped the turn. A user's own
  // folder stays in place since the launch would keep that explicit CLAUDE_CONFIG_DIR.
  if (folder?.kind === 'own-folder' || (!folder && !stopped)) {
    return { outcome: 'skipped', reason: folder ? 'own-folder' : 'unknown-account' }
  }
  if (folder) {
    const onSelected = isClaudePaneOnAccount(folder, launchAccountId, host)
    if (
      onSelected &&
      !accountPicker &&
      !isHeldAtUsageLimitPicker(pane.ptyId) &&
      !(restartLimited && stopped)
    ) {
      return { outcome: stopped ? 'continued' : 'current' }
    }
  }
  const resumable = resolveAgentAccountRestartResumeStartup('claude', {
    tabId: pane.tabId,
    leafId: pane.leafId,
    worktreeId: pane.worktreeId,
    shellOverride: pane.tab.shellOverride,
    reserve: false
  })
  if (!resumable) {
    return { outcome: 'skipped', reason: 'no-session' }
  }
  const status = useAppStore.getState().agentStatusByPaneKey[makePaneKey(pane.tabId, pane.leafId)]
  return { outcome: !stopped && isClaudeWaitingForUser(status) ? 'waiting-user' : 'restarting' }
}

export async function handleClaudeSessionRestartRequest(
  request: PromptClaudeRestartRequest,
  listAccounts: () => Promise<ClaudeRateLimitAccountsState>
): Promise<PromptClaudeRestartResult> {
  const reopened: PromptClaudeRestartResult['sessions'] = []
  if (request.broken) {
    // 실패 줄의 세션은 claude 가 없어 아래 목록에 안 잡힌다. 「다시 시도」와 같은 길로 그 창에서 다시 연다.
    for (const failure of getClaudeResumeFailures()) {
      if (
        request.panes &&
        !request.panes.some((w) => w.tabId === failure.tabId && w.leafId === failure.leafId)
      ) {
        continue
      }
      retryClaudeResume(failure.ptyId)
      reopened.push({
        tabId: failure.tabId,
        leafId: failure.leafId,
        limited: false,
        outcome: 'reopening',
        ...(failure.reason ? { reason: failure.reason } : {})
      })
    }
  }
  const host = await listAccounts()
  // Why: panes with no hook evidence would be skipped as unknown-account and have no resume id.
  await fillClaudePaneSessionsFromProcesses()
  const launchAccountId = claudeLaunchAccountId(
    host,
    getProviderAccountActiveIdForView(host, HOST_VIEW)
  )
  const processPanes = recentClaudeProcessPanes()
  const wanted = request.panes
  const live = [...localClaudePanes(useAppStore.getState(), { kind: 'local' }, HOST_VIEW)].filter(
    (pane) =>
      pane.inLane && (!processPanes || processPanes.has(makePaneKey(pane.tabId, pane.leafId)))
  )
  const panes = live.filter(
    (pane) => !wanted || wanted.some((w) => w.tabId === pane.tabId && w.leafId === pane.leafId)
  )
  const groups = new Map<string, LocalClaudePane[]>()
  for (const pane of live) {
    if (pane.sessionId) {
      const group = groups.get(pane.sessionId) ?? []
      group.push(pane)
      groups.set(pane.sessionId, group)
    }
  }
  for (const group of groups.values()) {
    group.sort((a, b) => a.tab.createdAt - b.tab.createdAt)
  }
  const stoppedPanes = new Set(await findClaudeSessionsStoppedAtUsageLimit(panes))
  const looked =
    request.limitedOnly || request.broken ? panes.filter((pane) => stoppedPanes.has(pane)) : panes
  const continueText = request.continueText ?? claudeContinueLine()
  const restarting: LocalClaudePane[] = []
  const sessions: PromptClaudeRestartResult['sessions'] = [...reopened]
  for (const pane of looked) {
    const limited = stoppedPanes.has(pane)
    const group = pane.sessionId ? groups.get(pane.sessionId) : undefined
    const primary = group && group.length > 1 ? group[0] : undefined
    const primaryName = primary ? (primary.tab.customTitle ?? primary.tab.title) : undefined
    if (primary && (primary === pane || !looked.includes(primary))) {
      toast.warning(
        translate(
          'prompt.claudeAccount.duplicateConversation',
          'This conversation is open in more than one window. Keep “{{name}}” and close the other window.',
          { name: primaryName ?? primary.tabId }
        ),
        { id: `claude-duplicate-${pane.sessionId}` }
      )
    }
    if (primary && primary !== pane) {
      sessions.push({
        tabId: pane.tabId,
        leafId: pane.leafId,
        limited,
        outcome: 'skipped',
        reason: 'duplicate-session',
        primaryName
      })
      continue
    }
    let decision = decide(pane, limited, host, launchAccountId, request.restartLimited === true)
    if (primary && decision.reason === 'no-session') {
      // The launch guard will not reopen over a second live writer. Let the user close it first.
      decision = { outcome: 'skipped', reason: 'duplicate-session', primaryName }
    }
    sessions.push({ tabId: pane.tabId, leafId: pane.leafId, limited, ...decision })
    if (decision.outcome === 'restarting' || decision.outcome === 'waiting-user') {
      restarting.push(pane)
    } else if (decision.outcome === 'continued') {
      const picker =
        decision.reason === 'account-picker' ? accountMismatchPickerHold(pane.ptyId) : null
      void (
        picker
          ? chooseCopyInAccountMismatchPicker(toCandidate(pane), picker.copyTo)
          : Promise.resolve(true)
      )
        .catch(() => false)
        .then((ready) => (ready ? sendContinueWhenReady(toCandidate(pane), continueText) : false))
    }
  }
  if (restarting.length > 0) {
    queueClaudeRestartsWithContinue(
      restarting.map(toCandidate),
      restarting.filter((pane) => stoppedPanes.has(pane)).map(toCandidate),
      {
        account:
          launchAccountId === null && host.systemDefaultEmail
            ? host.systemDefaultEmail
            : getClaudeAccountLabel(host, launchAccountId),
        continueText
      }
    )
  }
  return { sessions }
}
