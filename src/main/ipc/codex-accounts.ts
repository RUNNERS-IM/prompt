import { app, BrowserWindow, clipboard, dialog, ipcMain, type WebContents } from 'electron'
import type { CodexAccountAddTarget, CodexAccountService } from '../codex-accounts/service'
import type { CodexAccountSelectionTarget } from '../codex-accounts/runtime-selection'
import { broadcastCodexPendingLoginUrl } from './codex-pending-login-url-broadcast'
import { openAccountSignInLink } from './account-sign-in-link-opener'
import { listRecordedCodexPaneLanes } from '../codex/codex-pane-account-registry'
import { forgetStaleCodexPanes, listStaleCodexPanes } from '../codex/codex-stale-pane-accounts'
import type { GlobalSettings } from '../../shared/global-settings-types'
import type { HostAccountSignInChannel } from '../../shared/host-account-sign-in-types'

async function withCodexDeviceSignIn<T>(
  sender: WebContents,
  getSettings: (() => GlobalSettings) | undefined,
  action: 'add' | 'reauthenticate',
  signIn: (channel: HostAccountSignInChannel) => Promise<T>
): Promise<T> {
  const owner = BrowserWindow.fromWebContents(sender)
  const flow = new AbortController()
  const cancel = (): void => flow.abort()
  owner?.once('closed', cancel)
  try {
    return await signIn({
      signal: flow.signal,
      nextCode: () =>
        Promise.reject(new Error('Codex device sign-in does not accept a pasted code.')),
      onPrompt: ({ url, userCode }) => {
        if (!owner || owner.isDestroyed() || !userCode || flow.signal.aborted) {
          cancel()
          return
        }
        const language = getSettings?.().uiLanguage
        const korean = (language && language !== 'system' ? language : app.getLocale()).startsWith(
          'ko'
        )
        void dialog
          .showMessageBox(owner, {
            type: 'info',
            message:
              action === 'add'
                ? korean
                  ? 'Codex 계정 추가'
                  : 'Add Codex account'
                : korean
                  ? 'Codex 다시 로그인'
                  : 'Sign in to Codex again',
            detail: korean
              ? `로그인 페이지에서 이 코드를 입력하세요. ${userCode}`
              : `Enter this code on the sign-in page. ${userCode}`,
            buttons: korean
              ? ['코드 복사 및 로그인 페이지 열기', '취소']
              : ['Copy code and open sign-in page', 'Cancel'],
            defaultId: 0,
            cancelId: 1,
            signal: flow.signal
          })
          .then(({ response }) => {
            if (flow.signal.aborted || response !== 0) {
              cancel()
              return
            }
            clipboard.writeText(userCode)
            openAccountSignInLink('codex', url)
          })
          .catch(cancel)
      }
    })
  } finally {
    flow.abort()
    owner?.removeListener('closed', cancel)
  }
}

export function registerCodexAccountHandlers(
  codexAccounts: CodexAccountService,
  getSettings?: () => GlobalSettings
): void {
  ipcMain.handle('codexAccounts:listStalePanes', (_event, args: { ptyIds?: unknown }) => {
    const settings = getSettings?.()
    if (!settings || !Array.isArray(args?.ptyIds)) {
      return []
    }
    return listStaleCodexPanes({
      ptyIds: args.ptyIds.filter((ptyId): ptyId is string => typeof ptyId === 'string'),
      settings
    })
  })
  ipcMain.handle('codexAccounts:listRecordedPaneLanes', (_event, args: { ptyIds?: unknown }) => {
    if (!Array.isArray(args?.ptyIds)) {
      return {}
    }
    return listRecordedCodexPaneLanes(
      args.ptyIds.filter((ptyId): ptyId is string => typeof ptyId === 'string')
    )
  })
  ipcMain.handle('codexAccounts:forgetStalePanes', (_event, args: { ptyIds?: unknown }) => {
    if (!Array.isArray(args?.ptyIds)) {
      return
    }
    forgetStaleCodexPanes(args.ptyIds.filter((ptyId): ptyId is string => typeof ptyId === 'string'))
  })
  ipcMain.handle('codexAccounts:list', () => codexAccounts.listAccounts())
  ipcMain.handle(
    'codexAccounts:add',
    (event, args?: CodexAccountAddTarget & { deviceAuth?: boolean }) => {
      if (args?.deviceAuth !== true || args.runtime === 'wsl') {
        return codexAccounts.addAccount(args)
      }
      return withCodexDeviceSignIn(event.sender, getSettings, 'add', (channel) =>
        codexAccounts.addAccountWithDeviceCode(channel)
      )
    }
  )
  ipcMain.handle('codexAccounts:cancelPendingLogin', () => codexAccounts.cancelPendingLogin())
  ipcMain.handle('codexAccounts:pendingLoginUrl', () => codexAccounts.getPendingLoginUrl())
  // Settings reads the current link on mount; broadcasts carry later changes.
  codexAccounts.onPendingLoginUrlChanged(broadcastCodexPendingLoginUrl)
  codexAccounts.setWslLoginUrlOpener((url) => openAccountSignInLink('codex', url))
  ipcMain.handle(
    'codexAccounts:reauthenticate',
    async (
      event,
      args: {
        accountId: string
        activateIfSelectionWasEmpty?: boolean
        deviceAuth?: boolean
      }
    ) => {
      const options = { activateIfSelectionWasEmpty: args.activateIfSelectionWasEmpty === true }
      if (args.deviceAuth !== true) {
        return codexAccounts.reauthenticateAccount(args.accountId, options)
      }

      return withCodexDeviceSignIn(event.sender, getSettings, 'reauthenticate', (channel) =>
        codexAccounts.reauthenticateAccount(args.accountId, options, channel)
      )
    }
  )
  ipcMain.handle('codexAccounts:remove', (_event, args: { accountId: string }) =>
    codexAccounts.removeAccount(args.accountId)
  )
  ipcMain.handle(
    'codexAccounts:select',
    (_event, args: { accountId: string | null } & CodexAccountSelectionTarget) => {
      if (!args.runtime) {
        // Legacy renderers omit runtime; infer it from the account so valid WSL selection still works.
        return codexAccounts.selectAccount(args.accountId)
      }
      return codexAccounts.selectAccountForTarget(args.accountId, args)
    }
  )
}
