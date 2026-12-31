import { Pause, Play } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { readClaudePausedAccountIds } from '../../../../shared/claude-account-switch-settings'
import type { ClaudeRateLimitAccountsState } from '../../../../shared/managed-account-types'
import { formatPlanLabel } from '../status-bar/usage-roster-formatting'
import { getProviderAccountActiveIdForView } from './provider-account-visibility'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'

const HOST_VIEW = { runtime: 'host' } as const

/** 2026-12-21 사용자 답 1A: 이 맥의 계정 하나를 자동 전환에서 빼 둔다. 손으로 고르기는 그대로 된다. */
export function useClaudeAccountPaused(accountId: string): boolean {
  return useAppStore((s) => readClaudePausedAccountIds(s.settings).has(accountId))
}

export function ClaudeAccountPauseButton({
  accountId,
  disabled
}: {
  accountId: string
  disabled: boolean
}): React.JSX.Element | null {
  const paused = useClaudeAccountPaused(accountId)
  // Why: 2026-12-31 사용자 답(계정 칸 카드 1A, 「쉬게두기는 빼고」). 새로 쉬게 두는 단추는 없애고,
  // 이미 쉬는 계정만 「다시 쓰기」를 남겨 자동 전환에서 빠진 채 묶이지 않게 한다.
  if (!paused) {
    return null
  }
  const toggle = (): void => {
    const { settings, updateSettings } = useAppStore.getState()
    const ids = readClaudePausedAccountIds(settings)
    if (paused) {
      ids.delete(accountId)
    } else {
      ids.add(accountId)
    }
    void updateSettings({ claudePausedAccountIds: [...ids] })
  }
  return (
    <Button
      variant="ghost"
      size="xs"
      aria-pressed={paused}
      title={translate(
        'prompt.claudeAccount.pauseHint',
        'Paused accounts are skipped when Prompt switches accounts at the usage limit.'
      )}
      onClick={(event) => {
        event.stopPropagation()
        toggle()
      }}
      disabled={disabled}
      className="h-6 px-2 text-muted-foreground hover:text-foreground"
    >
      {paused ? <Play className="size-3" /> : <Pause className="size-3" />}
      {paused
        ? translate('prompt.claudeAccount.resume', 'Resume')
        : translate('prompt.claudeAccount.pause', 'Pause')}
    </Button>
  )
}

/** 쉬는 계정의 이름 · 설명을 흐리게 그린다(원본 orca #69471). */
export function ClaudeAccountPausedDim({
  accountId,
  children
}: {
  accountId: string
  children: React.ReactNode
}): React.JSX.Element {
  const paused = useClaudeAccountPaused(accountId)
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 ${paused ? 'opacity-60' : ''}`}>{children}</div>
  )
}

export function ClaudeAccountPausedBadge({
  accountId
}: {
  accountId: string
}): React.JSX.Element | null {
  if (!useClaudeAccountPaused(accountId)) {
    return null
  }
  return (
    <Badge
      variant="outline"
      className="h-4 shrink-0 rounded px-1.5 text-[10px] font-medium leading-none text-foreground/70"
    >
      {translate('prompt.claudeAccount.paused', 'Paused')}
    </Badge>
  )
}

/**
 * 2026-12-21 사용자 답 2A: 이 계정 로그인에 적힌 요금제(Pro · Max 20x). 지금 계정은 이 맥의 사용량
 * 읽기, 다른 계정은 그 계정 이름으로 읽은 사용량에서 가져온다. 모르면 비워 둔다.
 */
export function claudeAccountPlanLabel(
  accountId: string,
  accounts: ClaudeRateLimitAccountsState,
  rateLimits: ReturnType<typeof useAppStore.getState>['rateLimits']
): string | null {
  const reading =
    getProviderAccountActiveIdForView(accounts, HOST_VIEW) === accountId &&
    rateLimits.claudeTarget.runtime === 'host'
      ? rateLimits.claude
      : rateLimits.inactiveClaudeAccounts.find((entry) => entry.accountId === accountId)?.rateLimits
  return reading?.status === 'ok' ? formatPlanLabel(reading.planType) : null
}

export function ClaudeAccountPlan({
  accountId,
  accounts
}: {
  accountId: string
  accounts: ClaudeRateLimitAccountsState
}): React.JSX.Element | null {
  const label = useAppStore((s) => claudeAccountPlanLabel(accountId, accounts, s.rateLimits))
  return label ? <>{label} · </> : null
}
