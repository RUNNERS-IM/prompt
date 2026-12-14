import { useAppStore } from '@/store'
import type { ClaudeRateLimitAccountsState } from '../../../shared/managed-account-types'
import type { InactiveAccountUsage, ProviderRateLimits } from '../../../shared/rate-limit-types'
import {
  claudeLimitsFreeAt,
  claudeLimitsNextResetAt
} from '../../../shared/claude-account-auto-pick'
import { agentRetryableFailureKind } from '../../../shared/agent-main-agent-verdict'
import { normalizeAgentProviderSession } from '../../../shared/agent-session-resume'
import type { AgentStatusEntry } from '../../../shared/agent-status-types'
import { claudeLaunchAccountId } from './claude-session-account-move'
import { isClaudePaneOnAccount, resolveClaudePaneFolder } from './claude-pane-account-folder'

/**
 * 새 계정의 사용량을 이 안에 오류 없이 읽었을 때만 그 계정으로 바꾼다. 사용량을 읽었다는 것은 그 계정
 * 로그인이 살아 있다는 뜻이다(2026-12-10 사용자: 「클로드 계정이 성공하는지 체크하고 바꾸고」).
 */
export const LOGIN_CHECK_FRESH_MS = 10 * 60_000

/** 다른 계정의 사용량: 최근에 오류 없이 읽은 것만. 오래됐거나 오류면 로그인을 확인 못 한 것으로 본다. */
export function checkedLimits(
  inactive: readonly InactiveAccountUsage[],
  accountId: string,
  now: number
): ProviderRateLimits | null {
  const entry = inactive.find((candidate) => candidate.accountId === accountId)
  if (!entry?.rateLimits || entry.rateLimits.error) {
    return null
  }
  return now - entry.updatedAt <= LOGIN_CHECK_FRESH_MS ? entry.rateLimits : null
}

/** When the first full login frees up: the current one, or a saved account that also ran out. */
export function firstFreeAt(
  usage: { active: ProviderRateLimits | null },
  candidates: readonly { limits: ProviderRateLimits | null }[],
  now: number
): number | null {
  const times = [
    claudeLimitsFreeAt(usage.active, now) ?? claudeLimitsNextResetAt(usage.active, now),
    ...candidates.map((candidate) => claudeLimitsFreeAt(candidate.limits, now))
  ].filter((at): at is number => at !== null)
  return times.length > 0 ? Math.min(...times) : null
}

export type LimitedPaneEvidence = { transcriptPath?: string; runningConfigDir?: string }

export function limitedPaneEvidence(row: AgentStatusEntry | undefined): LimitedPaneEvidence {
  return {
    transcriptPath: normalizeAgentProviderSession(row?.providerSession)?.transcriptPath,
    runningConfigDir: row?.claudeRunningConfigDir
  }
}

/**
 * 걸린 세션 하나라도 지금 계정에서 돌았으면 참. 흔적이 없어 계정을 모르는 세션은 지금 계정으로 본다.
 * 자기 폴더로 돈 세션은 이 맥 로그인과 상관없으므로 빼고 본다.
 */
export function anyReportOnCurrent(
  reports: readonly LimitedPaneEvidence[],
  accounts: ClaudeRateLimitAccountsState,
  currentId: string | null
): boolean {
  const saved = useAppStore.getState().settings?.claudeManagedAccounts ?? []
  const launchId = claudeLaunchAccountId(accounts, currentId)
  return reports.some((report) => {
    const folder = resolveClaudePaneFolder(
      report.transcriptPath,
      saved,
      accounts,
      report.runningConfigDir
    )
    if (folder === undefined) {
      return true
    }
    return isClaudePaneOnAccount(folder, launchId, accounts)
  })
}

/** Panes whose last turn the hook reported as stopped at the usage limit, local Claude only. */
export function usageLimitedPaneKeys(
  rows: Record<string, AgentStatusEntry | undefined>
): Set<string> {
  const keys = new Set<string>()
  for (const [paneKey, row] of Object.entries(rows)) {
    if (row && row.agentType === 'claude' && !row.connectionId) {
      if (agentRetryableFailureKind(row) === 'usage-limit') {
        keys.add(paneKey)
      }
    }
  }
  return keys
}
