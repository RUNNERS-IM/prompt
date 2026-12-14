import { ipcMain } from 'electron'
import type { ClaudeAccountService } from '../claude-accounts/service'
import type { ClaudeAccountSelectionTarget } from '../claude-accounts/runtime-selection'
import { openAccountSignInLink } from './account-sign-in-link-opener'
import { listClaudeProfileHomesAsync } from '../claude-accounts/claude-profile-homes'
import { probeClaudeRunningSessions } from '../claude-accounts/claude-running-session-probe'
import { rememberClaudeRunningSessions } from '../claude-accounts/claude-running-session-cache'
import { getAppEnvironment } from '../../shared/app-environment'
import type { ClaudeAccountSelectOptions } from '../claude-accounts/service'
import { appendClaudeAccountSwitchLog } from '../observability/claude-account-switch-log'
import type { ClaudeAccountSwitchLogEntry } from '../../shared/claude-account-switch-log-types'

export function registerClaudeAccountHandlers(claudeAccounts: ClaudeAccountService): void {
  claudeAccounts.setWslSignInLinkOpener((signInLink) => openAccountSignInLink('claude', signInLink))
  ipcMain.handle('claudeAccounts:list', () => claudeAccounts.listAccounts())
  ipcMain.handle('claudeAccounts:probeRunningSessions', async () => {
    const host = claudeAccounts.listAccounts()
    // Why every profile folder: a session can still run on an account removed from the list.
    const profileHomes = await listClaudeProfileHomesAsync(getAppEnvironment().getPath('userData'))
    const evidence = await probeClaudeRunningSessions([
      ...(host.systemDefaultHome ? [host.systemDefaultHome] : []),
      ...host.accounts.flatMap((account) => (account.home ? [account.home] : [])),
      ...profileHomes
    ])
    if (evidence) {
      rememberClaudeRunningSessions(evidence.sessions)
    }
    return evidence
  })
  ipcMain.handle(
    'claudeAccounts:add',
    (_event, args?: ClaudeAccountSelectionTarget & { copyLink?: boolean }) =>
      claudeAccounts.addAccount(args, args?.copyLink)
  )
  ipcMain.handle('claudeAccounts:cancelPendingLogin', () => claudeAccounts.cancelPendingLogin())
  ipcMain.handle(
    'claudeAccounts:reauthenticate',
    (_event, args: { accountId: string; copyLink?: boolean }) =>
      claudeAccounts.reauthenticateAccount(args.accountId, args.copyLink)
  )
  ipcMain.handle('claudeAccounts:waitForSignInLink', () => claudeAccounts.waitForSignInLink())
  ipcMain.handle('claudeAccounts:forgetDuplicate', (_event, args: { accountId: string }) =>
    claudeAccounts.forgetDuplicate(args.accountId)
  )
  ipcMain.handle('claudeAccounts:remove', (_event, args: { accountId: string }) =>
    claudeAccounts.removeAccount(args.accountId)
  )
  ipcMain.handle(
    'claudeAccounts:select',
    (
      _event,
      args: { accountId: string | null } & ClaudeAccountSelectionTarget & ClaudeAccountSelectOptions
    ) => {
      const options: ClaudeAccountSelectOptions = {
        reason: args.reason === 'auto-limit' ? 'auto-limit' : 'manual',
        ...(args.loginCheckedAt !== undefined ? { loginCheckedAt: args.loginCheckedAt } : {})
      }
      return args.runtime
        ? claudeAccounts.selectAccountForTarget(args.accountId, args, options)
        : claudeAccounts.selectAccount(args.accountId, options)
    }
  )
  // 창 쪽에서만 아는 일(세션을 몇 개 옮겼나 · 자동 바꾸기를 왜 건너뛰었나)을 같은 기록 파일에 남긴다.
  ipcMain.handle('claudeAccounts:log', (_event, entry: ClaudeAccountSwitchLogEntry) => {
    if (entry && (entry.event === 'sessions' || entry.event === 'auto-skip')) {
      appendClaudeAccountSwitchLog(entry)
    }
  })
}
