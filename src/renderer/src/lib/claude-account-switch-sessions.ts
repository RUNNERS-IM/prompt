import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { CodexAccountSelectionTarget } from '../../../shared/codex-selection-lane'
import type { ClaudeAccountSwitchRunningSessions } from '../../../shared/claude-account-switch-settings'
import type { ClaudeAccountSwitchReason } from '../../../shared/claude-account-switch-log-types'
import type { ClaudeHostFolders } from './claude-pane-account-folder'
import { claudeSwitchSessionLogger, countFound } from './claude-account-switch-session-log'
import type { RuntimeClientTarget } from '../../../shared/runtime-client-target'
import { getClaudeAccountLabel } from './claude-account-label'
import { warnUncheckedSessions } from './claude-account-restart-toast'
import { restartClaudeSessions } from './claude-account-switch-restart'
import { findClaudeLoginFollowers } from './claude-login-followers'
import { setClaudeLoginUnmovedPanes } from './claude-login-unmoved-panes'
import { fillClaudePaneSessionsFromProcesses } from './claude-running-session-fill'
import { notMovedSessions } from './claude-switch-session-labels'
import { findClaudeSessionsStoppedAtUsageLimit } from './claude-usage-limit-sessions'
import type {
  ClaudeAccountSnapshot,
  ClaudeAccountSwitchPrompt,
  ClaudeAccountSwitchPromptSessions
} from './claude-account-switch-prompt-types'
import {
  claudeLaunchAccountId,
  findClaudeSwitchSessions,
  findQueuedClaudeRestartsOnAccount,
  type ClaudeSessionMoveCandidate
} from './claude-session-account-move'

export type {
  ClaudeAccountSnapshot,
  ClaudeAccountSwitchPrompt,
  ClaudeAccountSwitchPromptSessions
} from './claude-account-switch-prompt-types'

let switchGeneration = 0
let prompt: ClaudeAccountSwitchPrompt | null = null
const promptListeners = new Set<() => void>()

function setPrompt(next: ClaudeAccountSwitchPrompt | null): void {
  prompt = next
  for (const listener of promptListeners) {
    listener()
  }
}

/** Test shots (RUNNERS_TEST_SHOTS) open the dialog with made-up sessions; null closes it. */
export function showClaudeAccountSwitchPromptForTestShots(
  next: Omit<ClaudeAccountSwitchPrompt, 'id'> | null
): void {
  setPrompt(next ? { ...next, id: ++switchGeneration } : null)
}

export function getClaudeAccountSwitchPrompt(): ClaudeAccountSwitchPrompt | null {
  return prompt
}

export function subscribeClaudeAccountSwitchPrompt(listener: () => void): () => void {
  promptListeners.add(listener)
  return () => promptListeners.delete(listener)
}

/** Answers the open dialog. "Don't ask again" only turns restarts on, as native chat's resume prompt does. */
export function answerClaudeAccountSwitchPrompt(
  answer: 'restart' | 'keep',
  options: {
    /** The sessions the user ticked; every listed session when absent. */
    ptyIds?: readonly string[]
    dontAskAgain?: boolean
  } = {}
): void {
  const request = prompt
  if (!request) {
    return
  }
  setPrompt(null)
  if (answer === 'restart') {
    const chosen = options.ptyIds
    // Why filtered: only sessions this question listed may restart.
    const listed = [...request.sessions.onAccount, ...request.sessions.elsewhere]
    const picked = chosen ? listed.filter((session) => chosen.includes(session.ptyId)) : listed
    void restartClaudeSessions(picked, { account: request.nextAccountLabel })
  }
  if (options.dontAskAgain) {
    void useAppStore.getState().updateSettings({ claudeAccountSwitchRunningSessions: 'restart' })
  }
}

/** After account selection applies, ask/restart/retain sessions on the outgoing account; show-confirmation leaves the caller’s toast. */
export async function handleRunningClaudeSessionsAfterSwitch(args: {
  owner: RuntimeClientTarget
  target: CodexAccountSelectionTarget
  before: ClaudeAccountSnapshot
  after: ClaudeAccountSnapshot
  /** 설정 대신 따를 값. 한도 자동 바꾸기는 'limited'(2026-12-10 사용자 답 1B). */
  policy?: ClaudeAccountSwitchRunningSessions
  reason?: ClaudeAccountSwitchReason
}): Promise<'show-confirmation' | 'handled'> {
  const readSwitchPolicy = (): ClaudeAccountSwitchRunningSessions => args.policy ?? readPolicy()
  const logSessions = claudeSwitchSessionLogger({ ...args, readPolicy: readSwitchPolicy })
  const fromAccountId = claudeLaunchAccountId(args.before.state, args.before.accountId)
  const toAccountId = claudeLaunchAccountId(args.after.state, args.after.accountId)
  // Why: a server's switch, or one between coinciding launch folders, moves nothing here.
  if (args.owner.kind !== 'local' || fromAccountId === toAccountId) {
    return 'show-confirmation'
  }
  const generation = ++switchGeneration
  setPrompt(null)
  // Why the new list: main read its folders and logins as it applied the switch.
  const host = args.after.state
  // Why: an accepted restart relaunches on whatever is selected when it runs, so it outlives switches.
  const store = useAppStore.getState()
  for (const ptyId of findQueuedClaudeRestartsOnAccount({
    owner: args.owner,
    target: args.target,
    accountId: toAccountId,
    host
  })) {
    store.consumePendingPaneAccountRestart(ptyId)
  }
  if (readSwitchPolicy() === 'keep') {
    return 'show-confirmation'
  }
  // Why first: a pane with no hook evidence has no known folder and would be left behind.
  await fillClaudePaneSessionsFromProcesses()
  let uncheckedCount = 0
  let unmoved: ClaudeSessionMoveCandidate[] = []
  const found = await findClaudeSwitchSessions({
    owner: args.owner,
    target: args.target,
    fromAccountId,
    toAccountId,
    host,
    onUnchecked: (sessions) => {
      uncheckedCount = sessions.length
      unmoved = sessions
      console.warn(
        '[claude-account-switch] could not read the foreground of',
        sessions.map((session) => session.ptyId)
      )
    }
  }).catch((error: unknown) => {
    console.warn('[claude-account-switch] session scan failed:', error)
    logSessions(0, 0, 0, error instanceof Error ? error.message : String(error))
    return null
  })
  if (generation !== switchGeneration) {
    return 'handled'
  }
  // Why re-read: the setting may change while the scan runs.
  const policy = readSwitchPolicy()
  if (policy === 'keep') {
    return 'show-confirmation'
  }
  setClaudeLoginUnmovedPanes(unmoved)
  if (uncheckedCount > 0) {
    warnUncheckedSessions(
      uncheckedCount,
      getClaudeAccountLabel(args.before.state, args.before.accountId)
    )
  }
  if (!found) {
    return 'show-confirmation'
  }
  const nextAccountLabel = getClaudeAccountLabel(args.after.state, args.after.accountId)
  const sessions: ClaudeAccountSwitchPromptSessions = {
    ...found,
    elsewhere: found.elsewhere.map((session) => ({
      ...session,
      accountLabel: getClaudeAccountLabel(args.after.state, session.accountId)
    }))
  }
  const labels = {
    previousAccountLabel: getClaudeAccountLabel(args.before.state, args.before.accountId),
    nextAccountLabel
  }
  // Why: a session stopped at its usage limit cannot continue where it is, whatever folder it ran
  // in, so it moves without a question; staying put is the one thing that never helps it.
  const stranded = found.cantMove.filter((session) => session.resumable)
  const strandedStopped = await findClaudeSessionsStoppedAtUsageLimit(stranded)
  if (generation !== switchGeneration) {
    return 'handled'
  }
  const notMoving = found.cantMove.length - strandedStopped.length
  if (policy === 'limited') {
    const stopped = await findClaudeSessionsStoppedAtUsageLimit([
      ...found.onAccount,
      ...found.elsewhere,
      ...strandedStopped
    ])
    if (stopped.length > 0 && generation === switchGeneration) {
      await restartClaudeSessions(stopped, { account: nextAccountLabel })
    }
    logSessions(stopped.length, countFound(found) - stopped.length, uncheckedCount)
    return 'handled'
  }
  if (policy === 'restart') {
    // Why every account: whichever way the account changed, all of this Mac's Claude sessions follow it.
    const moving = [...found.onAccount, ...found.elsewhere, ...strandedStopped]
    logSessions(moving.length, notMoving, uncheckedCount)
    if (moving.length === 0) {
      return 'show-confirmation'
    }
    await restartClaudeSessions(moving, {
      account: nextAccountLabel,
      others: notMoving,
      notMoved: notMovedSessions(
        found.cantMove.filter((session) => !strandedStopped.includes(session)),
        (movable) => {
          if (generation === switchGeneration) {
            void restartClaudeSessions(movable, { account: nextAccountLabel })
          }
        }
      ),
      review: () => {
        if (generation === switchGeneration) {
          setPrompt({
            id: generation,
            review: true,
            sessions: { ...sessions, onAccount: [], elsewhere: [] },
            ...labels
          })
        }
      }
    })
    return 'handled'
  }
  // Asking: sessions stopped at their limit move now; only the ones still working wait on the answer.
  const stoppedNow = await findClaudeSessionsStoppedAtUsageLimit([
    ...found.onAccount,
    ...found.elsewhere,
    ...strandedStopped
  ])
  if (generation !== switchGeneration) {
    return 'handled'
  }
  if (stoppedNow.length > 0) {
    await restartClaudeSessions(stoppedNow, { account: nextAccountLabel })
  }
  logSessions(stoppedNow.length, countFound(found) - stoppedNow.length, uncheckedCount)
  const moved = new Set(stoppedNow.map((session) => session.ptyId))
  const asking: ClaudeAccountSwitchPromptSessions = {
    onAccount: sessions.onAccount.filter((session) => !moved.has(session.ptyId)),
    elsewhere: sessions.elsewhere.filter((session) => !moved.has(session.ptyId)),
    cantMove: sessions.cantMove.filter((session) => !moved.has(session.ptyId))
  }
  // Why: other sessions are listed only alongside a move, so parallel-account users get no prompt.
  if (asking.onAccount.length === 0) {
    return stoppedNow.length > 0 ? 'handled' : 'show-confirmation'
  }
  setPrompt({ id: generation, sessions: asking, ...labels })
  return 'handled'
}

/** After `/login` in one pane, ask/restart/retain the other running sessions on that pane's folder. */
export async function handleRunningClaudeSessionsAfterLogin(args: {
  paneKey: string
  host?: ClaudeHostFolders
}): Promise<'handled' | 'nothing'> {
  if (readPolicy() === 'keep') {
    return 'nothing'
  }
  const generation = ++switchGeneration
  setPrompt(null)
  let unmoved: ClaudeSessionMoveCandidate[] = []
  const found = await findClaudeLoginFollowers({
    loginPaneKey: args.paneKey,
    host: args.host,
    onUnchecked: (sessions) => {
      unmoved = sessions
    }
  }).catch((error: unknown) => {
    console.warn('[claude-login-sync] session scan failed:', error)
    return null
  })
  const policy = readPolicy()
  if (generation === switchGeneration && policy !== 'keep') {
    setClaudeLoginUnmovedPanes(unmoved)
  }
  if (
    generation !== switchGeneration ||
    !found ||
    found.sessions.length === 0 ||
    policy === 'keep'
  ) {
    return 'nothing'
  }
  const nextAccountLabel =
    found.accountId === null && args.host?.systemDefaultEmail
      ? args.host.systemDefaultEmail
      : getClaudeAccountLabel(args.host ?? { accounts: [] }, found.accountId)
  if (policy === 'restart' || policy === 'limited') {
    const restarting =
      policy === 'limited'
        ? await findClaudeSessionsStoppedAtUsageLimit(found.sessions)
        : found.sessions
    if (restarting.length === 0 || generation !== switchGeneration) {
      return 'nothing'
    }
    await restartClaudeSessions(restarting, { account: nextAccountLabel })
    return 'handled'
  }
  setPrompt({
    id: generation,
    sessions: { onAccount: found.sessions, elsewhere: [], cantMove: [] },
    previousAccountLabel: translate(
      'accounts.claude.loginSync.previousLogin',
      'the previous login'
    ),
    nextAccountLabel
  })
  return 'handled'
}

/** Why a toast: these sessions keep the previous account, and only a manual restart moves them. */
function readPolicy(): ClaudeAccountSwitchRunningSessions {
  return useAppStore.getState().settings?.claudeAccountSwitchRunningSessions ?? 'ask'
}

export function resetClaudeAccountSwitchSessionsForTests(): void {
  switchGeneration = 0
  setPrompt(null)
}
