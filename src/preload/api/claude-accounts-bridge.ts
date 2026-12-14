import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../api-types'
import type { ClaudeAccountSwitchLogEntry } from '../../shared/claude-account-switch-log-types'

export const claudeAccountsApi = {
  list: () => ipcRenderer.invoke('claudeAccounts:list'),
  probeRunningSessions: () => ipcRenderer.invoke('claudeAccounts:probeRunningSessions'),
  add: (args?: { runtime?: 'host' | 'wsl'; wslDistro?: string | null; copyLink?: boolean }) =>
    ipcRenderer.invoke('claudeAccounts:add', args),
  cancelPendingLogin: (): Promise<boolean> =>
    ipcRenderer.invoke('claudeAccounts:cancelPendingLogin'),
  reauthenticate: (args: { accountId: string; copyLink?: boolean }) =>
    ipcRenderer.invoke('claudeAccounts:reauthenticate', args),
  waitForSignInLink: (): Promise<string | null> =>
    ipcRenderer.invoke('claudeAccounts:waitForSignInLink'),
  forgetDuplicate: (args) => ipcRenderer.invoke('claudeAccounts:forgetDuplicate', args),
  remove: (args: { accountId: string }) => ipcRenderer.invoke('claudeAccounts:remove', args),
  select: (args: {
    accountId: string | null
    runtime?: 'host' | 'wsl'
    wslDistro?: string | null
    reason?: 'auto-limit' | 'manual'
    loginCheckedAt?: number | null
  }) => ipcRenderer.invoke('claudeAccounts:select', args),
  log: (entry: ClaudeAccountSwitchLogEntry): Promise<void> =>
    ipcRenderer.invoke('claudeAccounts:log', entry)
} satisfies PreloadApi['claudeAccounts']
