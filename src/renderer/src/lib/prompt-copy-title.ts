import { terminalTabSetName } from '../../../shared/tab-title-resolution'
import { locateTerminalTab } from '@/store/terminals/terminal-tab-location'
import { resolveAiVaultResumeStartupShell } from './ai-vault-resume-shell'
import { getRendererAppPlatform } from './renderer-app-platform'
import { useAppStore } from '@/store'

export function copyShell(worktreeId: string) {
  return resolveAiVaultResumeStartupShell({
    state: useAppStore.getState(),
    worktreeId,
    platform: getRendererAppPlatform()
  })
}

export function copyTitle(tabId: string) {
  const row = locateTerminalTab(useAppStore.getState().tabsByWorktree ?? {}, tabId)
  return row ? terminalTabSetName(row.tab) : ''
}
