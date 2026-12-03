import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import { isClaudePaneOnAccount, resolveClaudePaneFolder } from '@/lib/claude-pane-account-folder'
import { claudeLaunchAccountId } from '@/lib/claude-session-account-move'
import { isHeldAtUsageLimitPicker } from '@/lib/claude-usage-limit-sessions'
import { agentRetryableFailureKind } from '../../../../shared/agent-main-agent-verdict'
import { normalizeAgentProviderSession } from '../../../../shared/agent-session-resume'
import type { ClaudeRateLimitAccountsState } from '../../../../shared/managed-account-types'
import { makePaneKey } from '../../../../shared/stable-pane-id'

export function PromptClaudeOldAccountHint({
  accounts,
  activeId
}: {
  accounts: ClaudeRateLimitAccountsState
  activeId: string | null
}): React.JSX.Element | null {
  const oldAccountAtLimit = useAppStore((state) => {
    const tabId = state.activeTabId
    const layout = tabId ? state.terminalLayoutsByTabId?.[tabId] : undefined
    const leafId = layout?.activeLeafId
    if (!tabId || !leafId) {
      return false
    }
    const row = state.agentStatusByPaneKey?.[makePaneKey(tabId, leafId)]
    const ptyId = layout.ptyIdsByLeafId?.[leafId]
    if (
      row?.agentType !== 'claude' ||
      (agentRetryableFailureKind(row) !== 'usage-limit' &&
        !(ptyId && isHeldAtUsageLimitPicker(ptyId)))
    ) {
      return false
    }
    const folder = resolveClaudePaneFolder(
      normalizeAgentProviderSession(row.providerSession)?.transcriptPath,
      state.settings?.claudeManagedAccounts ?? [],
      accounts,
      row.claudeRunningConfigDir
    )
    return Boolean(
      folder &&
      folder.kind !== 'own-folder' &&
      !isClaudePaneOnAccount(folder, claudeLaunchAccountId(accounts, activeId), accounts)
    )
  })
  return oldAccountAtLimit ? (
    <span className="col-span-full row-start-2 mt-0.5 block break-words px-2 text-2xs leading-4 text-worktree-sidebar-foreground/70">
      {translate(
        'prompt.claudeAccount.restartOldAccount',
        'This session is running on the previous account. Restart the session to continue on the new account.'
      )}
    </span>
  ) : null
}
