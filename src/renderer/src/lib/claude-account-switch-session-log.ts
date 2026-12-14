import type { ClaudeAccountSwitchRunningSessions } from '../../../shared/claude-account-switch-settings'
import type { ClaudeAccountSwitchReason } from '../../../shared/claude-account-switch-log-types'
import { getClaudeAccountLabel } from './claude-account-label'
import type { ClaudeAccountSnapshot } from './claude-account-switch-prompt-types'
import type { ClaudeSwitchSessions } from './claude-session-account-move'

/** 바꾼 뒤 찾은 세션 수(옮길 것 · 다른 계정 · 옮길 수 없는 것 모두). */
export function countFound(found: ClaudeSwitchSessions): number {
  return found.onAccount.length + found.elsewhere.length + found.cantMove.length
}

/**
 * 계정을 바꾼 뒤 세션을 몇 개 다시 켜고 몇 개 두었는지 기록 파일에 한 줄 남긴다
 * (2026-12-10 사용자: 「로그들을 남기게 하고 로그들을 우리가 수집하는 방식」).
 */
export function claudeSwitchSessionLogger(args: {
  before: ClaudeAccountSnapshot
  after: ClaudeAccountSnapshot
  reason?: ClaudeAccountSwitchReason
  readPolicy: () => ClaudeAccountSwitchRunningSessions
}): (restarted: number, kept: number, unchecked: number, error?: string) => void {
  const label = (snapshot: ClaudeAccountSnapshot): string | null =>
    snapshot.accountId === null ? null : getClaudeAccountLabel(snapshot.state, snapshot.accountId)
  const fromEmail = label(args.before)
  const toEmail = label(args.after)
  return (restarted, kept, unchecked, error) => {
    // Why: node-side tests run this without a window.
    if (typeof window === 'undefined') {
      return
    }
    void window.api?.claudeAccounts?.log?.({
      event: 'sessions',
      reason: args.reason ?? 'manual',
      fromEmail,
      toEmail,
      policy: args.readPolicy(),
      restarted,
      kept,
      unchecked,
      ...(error ? { error } : {})
    })
  }
}
