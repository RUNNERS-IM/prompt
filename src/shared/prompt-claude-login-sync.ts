// A `/login` in one Claude pane changes the login only that pane holds in memory; main reads the
// transcript record so the window can move the other panes on the same folder to the new login.

import type { ClaudeRateLimitAccountsState } from './managed-account-types'

export const PROMPT_CLAUDE_LOGIN_CHANNEL = 'prompt:claudeLogin'
export const PROMPT_CLAUDE_ACCOUNT_SWITCHED_CHANNEL = 'prompt:claudeAccountSwitched'
export const PROMPT_CLAUDE_RESTART_REQUEST_CHANNEL = 'prompt:claudeRestartRequest'
export const PROMPT_CLAUDE_RESTART_REPLY_CHANNEL = 'prompt:claudeRestartReply'

export type PromptClaudeLoginEvent = {
  paneKey: string
  sessionId: string
}

/** A switch made outside the window (`prompt account select`), which the window did not see. */
export type PromptClaudeAccountSwitchedEvent = {
  before: ClaudeRateLimitAccountsState
  after: ClaudeRateLimitAccountsState
}

export type PromptClaudeRestartPane = { tabId: string; leafId: string }

/** `prompt session restart`: move Claude sessions onto the selected account and pick their work back up. */
export type PromptClaudeRestartRequest = {
  /** The sessions to look at; every local Claude session when absent. */
  panes?: PromptClaudeRestartPane[]
  /** Only sessions stopped at their usage limit, the limit picker included. */
  limitedOnly: boolean
  /**
   * 다시 열기에 실패해 셸만 남은 세션(「다시 시도」 줄)도 같은 창에서 다시 연다.
   * 계정을 바꾼 뒤 「시작 명령 오류」 등으로 멈춘 세션을 한 번에 살리려고 있다.
   */
  broken?: boolean
  /** The line sent to sessions stopped at the limit; the window's own wording when absent. */
  continueText?: string
  /**
   * Restart sessions stopped at the limit even when already on the selected folder. The login behind
   * that folder changed, and a running Claude keeps the old token in memory, so the line alone fails.
   */
  restartLimited?: boolean
}

/**
 * `continued`: already on the selected login, so the continue line alone resumes it.
 *   With reason `account-picker` it first picks "Copy to <login> and continue" on Claude's other-account picker.
 * `restarting`: on another account folder, or waiting on the limit picker, so it restarts on the selected one.
 * `current`: already on the selected login and not stopped; nothing to do.
 * `skipped`: can't be moved (own config folder, unknown account, no session to resume).
 */
export type PromptClaudeRestartOutcome =
  | 'continued'
  | 'restarting'
  | 'waiting-user'
  | 'current'
  | 'skipped'
  | 'reopening'

export type PromptClaudeRestartResult = {
  sessions: (PromptClaudeRestartPane & {
    limited: boolean
    outcome: PromptClaudeRestartOutcome
    reason?: string
    primaryName?: string
  })[]
}

export type PromptClaudeLoginSyncApi = {
  onLogin: (callback: (event: PromptClaudeLoginEvent) => void) => () => void
  onAccountSwitched: (callback: (event: PromptClaudeAccountSwitchedEvent) => void) => () => void
  /** Answers each request with the callback's result. */
  onRestartRequest?: (
    callback: (request: PromptClaudeRestartRequest) => Promise<PromptClaudeRestartResult>
  ) => () => void
}
