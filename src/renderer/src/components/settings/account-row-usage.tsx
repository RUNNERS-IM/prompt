import { useEffect } from 'react'
import { isWebClientLocation } from '@/lib/web-client-location'
import { useAppStore } from '../../store'
import { AccountUsage } from '../sidebar/prompt-claude-account-usage'

export function AccountRowUsage({
  provider,
  id,
  active
}: {
  provider: 'claude' | 'codex'
  id: string | null
  active: boolean
}): React.JSX.Element {
  const limits = useAppStore((s) => {
    const state = s.rateLimits
    if (active) {
      const target = provider === 'claude' ? state.claudeTarget : state.codexTarget
      return target.runtime === 'host' ? state[provider] : null
    }
    const saved = provider === 'claude' ? state.inactiveClaudeAccounts : state.inactiveCodexAccounts
    return saved.find((entry) => entry.accountId === id)?.rateLimits ?? null
  })
  return (
    <div className="mt-1 flex w-full min-w-0 flex-col gap-1">
      <AccountUsage accountId={id} limits={limits} settingsRow />
    </div>
  )
}

export function useAccountUsageOnOpen(localHost: boolean): void {
  const fetchClaudeUsage = useAppStore((s) => s.fetchInactiveClaudeAccountUsage)
  const fetchCodexUsage = useAppStore((s) => s.fetchInactiveCodexAccountUsage)
  useEffect(() => {
    if (!localHost || isWebClientLocation()) {
      return
    }
    void fetchClaudeUsage()
    void fetchCodexUsage()
  }, [localHost, fetchClaudeUsage, fetchCodexUsage])
}
