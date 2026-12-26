import type { AppState } from '@/store/types'
import { terminalTabSetName } from '../../../shared/tab-title-resolution'

/**
 * The name someone set on the tab (rename, `prompt session rename`, create --title), for Claude's
 * `--name`; '' when the tab has none, so Claude keeps its own title.
 */
export function claudeResumeSessionName(
  state: Pick<AppState, 'tabsByWorktree'>,
  worktreeId: string,
  tabId: string | null | undefined
): string {
  if (!tabId) {
    return ''
  }
  const tab = state.tabsByWorktree[worktreeId]?.find((entry) => entry.id === tabId)
  return tab ? terminalTabSetName(tab) : ''
}
