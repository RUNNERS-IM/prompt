import { toast } from 'sonner'
import { getIntlLocale, translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { ClaudeRateLimitAccountsState } from '../../../shared/managed-account-types'
import { getProviderAccountActiveIdForView } from '@/components/settings/provider-account-visibility'
import { getClaudeAccountLabel } from './claude-account-label'
import { handleRunningClaudeSessionsAfterSwitch } from './claude-account-switch-sessions'

const HOST_VIEW = { runtime: 'host' } as const

export function announceAllFull(resumeAt: number): void {
  const time = new Date(resumeAt).toLocaleString(getIntlLocale(), {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit'
  })
  toast.info(
    translate('prompt.claudeAccount.allLimitsFull', 'Every Claude account has reached its limit'),
    {
      description: translate(
        'prompt.claudeAccount.allLimitsFullReason',
        'Sessions stopped at the limit continue on their own at {{time}}, when the first one resets.',
        { time }
      )
    }
  )
}

export function announceAutoPick(
  before: ClaudeRateLimitAccountsState,
  after: ClaudeRateLimitAccountsState
): void {
  const previousId = getProviderAccountActiveIdForView(before, HOST_VIEW)
  const nextId = getProviderAccountActiveIdForView(after, HOST_VIEW)
  void useAppStore.getState().fetchSettings()
  const previous = getClaudeAccountLabel(before, previousId)
  const next = getClaudeAccountLabel(after, nextId)
  toast.info(
    translate('prompt.claudeAccount.autoPickSwitched', 'Switched Claude to {{next}}', { next }),
    {
      description: translate(
        'prompt.claudeAccount.limitRescuedReason',
        '{{previous}} reached its usage limit. Sessions stopped at the limit continue on {{next}}.',
        { previous, next }
      )
    }
  )
  // 저절로 바뀔 때는 한도로 멈춘 세션만 옮기고 일하던 세션은 둔다(2026-12-10 사용자 답 1B).
  // 「두기」로 해 둔 사람은 그대로 둔다.
  const policy =
    useAppStore.getState().settings?.claudeAccountSwitchRunningSessions === 'keep'
      ? 'keep'
      : 'limited'
  void handleRunningClaudeSessionsAfterSwitch({
    owner: { kind: 'local' },
    target: HOST_VIEW,
    before: { state: before, accountId: previousId },
    after: { state: after, accountId: nextId },
    policy,
    reason: 'auto-limit'
  })
}
