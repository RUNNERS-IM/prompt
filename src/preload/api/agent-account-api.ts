import type {
  ClaudeRateLimitAccountsState,
  CodexRateLimitAccountsState
} from '../../shared/managed-account-types'
import type { ClaudeRunningSessionSnapshot } from '../../shared/claude-running-session-evidence'
import type { CodexConfigSyncStatus } from '../../shared/codex-config-sync-types'
import type { CursorAccountStatus, GrokAccountStatus } from '../../shared/rate-limit-types'
import type { ZcodePlanCredentialsStatus } from '../../shared/zcode-plan-sites'
import type { MiniMaxCredentialsStatus } from '../../shared/minimax-credentials-status'
import type { ClaudeAccountSwitchLogEntry } from '../../shared/claude-account-switch-log-types'

export type CodexAccountsApi = {
  list: () => Promise<CodexRateLimitAccountsState>
  add: (args?: {
    runtime?: 'host' | 'wsl'
    wslDistro?: string | null
    deviceAuth?: boolean
  }) => Promise<CodexRateLimitAccountsState>
  cancelPendingLogin: () => Promise<boolean>
  getPendingLoginUrl: () => Promise<string | null>
  onPendingLoginUrlChanged: (callback: (url: string | null) => void) => () => void
  reauthenticate: (args: {
    accountId: string
    /** Local-only: activate the re-authed account when its runtime lane had no selection. */
    activateIfSelectionWasEmpty?: boolean
    deviceAuth?: boolean
  }) => Promise<CodexRateLimitAccountsState>
  remove: (args: { accountId: string }) => Promise<CodexRateLimitAccountsState>
  select: (args: {
    accountId: string | null
    runtime?: 'host' | 'wsl'
    wslDistro?: string | null
  }) => Promise<CodexRateLimitAccountsState>
  /** Live PTYs whose baked CODEX_HOME still points at a deselected account. */
  listStalePanes: (args: { ptyIds: string[] }) => Promise<
    {
      ptyId: string
      launchAccountId: string | null
      activeAccountId: string | null
    }[]
  >
  /** The selection lane each PTY launched from, keyed by pty id; unrecorded panes are absent. */
  listRecordedPaneLanes: (args: { ptyIds: string[] }) => Promise<Record<string, string>>
  /** Drops launch records so a dismissed prompt stays dismissed across restarts. */
  forgetStalePanes: (args: { ptyIds: string[] }) => Promise<void>
}

export type ClaudeAccountsApi = {
  list: () => Promise<ClaudeRateLimitAccountsState>
  /** Each running Claude's pane, config folder and session, read from the host's processes. */
  probeRunningSessions: () => Promise<ClaudeRunningSessionSnapshot | null>
  add: (args?: {
    runtime?: 'host' | 'wsl'
    wslDistro?: string | null
    /** Copy the sign-in link instead of opening the default browser. */
    copyLink?: boolean
  }) => Promise<ClaudeRateLimitAccountsState>
  cancelPendingLogin: () => Promise<boolean>
  reauthenticate: (args: {
    accountId: string
    copyLink?: boolean
  }) => Promise<ClaudeRateLimitAccountsState>
  /** The pending sign-in's link once Claude hands it over; null if it ends without one. */
  waitForSignInLink: () => Promise<string | null>
  forgetDuplicate?: (args: { accountId: string }) => Promise<ClaudeRateLimitAccountsState>
  remove: (args: { accountId: string }) => Promise<ClaudeRateLimitAccountsState>
  select: (args: {
    accountId: string | null
    runtime?: 'host' | 'wsl'
    wslDistro?: string | null
    /** 누가 불렀나. 한도 자동(auto-limit)은 바꾸는 중 · 막 바꾼 뒤면 거절된다. */
    reason?: 'auto-limit' | 'manual'
    /** 한도 자동일 때 새 계정 사용량을 읽어 로그인을 확인한 시각. */
    loginCheckedAt?: number | null
  }) => Promise<ClaudeRateLimitAccountsState>
  /** 계정 바꾸기 기록 파일에 창 쪽 사건을 한 줄 남긴다. 옛 판 main 에는 없다. */
  log?: (entry: ClaudeAccountSwitchLogEntry) => Promise<void>
}

export type GrokAccountsApi = {
  getStatus: () => Promise<GrokAccountStatus>
}

export type CursorAccountsApi = {
  getStatus: () => Promise<CursorAccountStatus>
}

export type MinimaxCredentialsApi = {
  // configured remains cookie OR API key for existing callers.
  getStatus: () => Promise<MiniMaxCredentialsStatus>
  saveCookie: (cookie: string) => Promise<MiniMaxCredentialsStatus>
  clearCookie: () => Promise<MiniMaxCredentialsStatus>
  saveApiKey: (key: string) => Promise<MiniMaxCredentialsStatus>
  clearApiKey: () => Promise<MiniMaxCredentialsStatus>
}

export type ZcodePlanCredentialsApi = {
  // Report presence of the saved key and read-only CLI credentials without exposing either value.
  getStatus: () => Promise<ZcodePlanCredentialsStatus>
  saveApiKey: (key: string) => Promise<ZcodePlanCredentialsStatus>
  clearApiKey: () => Promise<ZcodePlanCredentialsStatus>
}

export type CodexConfigSyncApi = {
  status: () => Promise<CodexConfigSyncStatus>
}
