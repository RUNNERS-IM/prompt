// 'limited' restarts only sessions stopped at their usage limit; working ones keep the old account.
export type ClaudeAccountSwitchRunningSessions = 'ask' | 'restart' | 'limited' | 'keep'

export type ClaudeAccountSwitchSettings = {
  /** Absent means 'ask'. */
  claudeAccountSwitchRunningSessions?: ClaudeAccountSwitchRunningSessions
  /**
   * Saved Claude accounts left out when Prompt switches on its own at the usage limit
   * (2026-12-21 사용자 답 1A). Choosing one by hand still works.
   */
  claudePausedAccountIds?: string[]
}

export function readClaudePausedAccountIds(
  settings: ClaudeAccountSwitchSettings | null | undefined
): Set<string> {
  const raw = settings?.claudePausedAccountIds
  return new Set(
    Array.isArray(raw)
      ? raw.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : []
  )
}
