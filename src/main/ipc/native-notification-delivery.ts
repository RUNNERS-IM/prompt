import type { BlockedNotificationPresentation } from '../notifications/macos-blocked-notification-batch'
import { app, Notification } from 'electron'
import type {
  NotificationDispatchRequest,
  NotificationDispatchResult,
  NotificationSettings
} from '../../shared/notification-settings-types'
import { safelyRevealWindow } from '../window/focus-existing-window'
import { isBackgroundLaunch } from '../window/foreground-activation-policy'
import { getRepoIdFromWorktreeId } from '../../shared/worktree/id'
import { parsePaneKey } from '../../shared/stable-pane-id'
import type { buildNotificationOptions } from './notification-options'
import { getEffectiveNotificationSoundId } from './notification-sound-selection'
import { macosNotificationIdentity } from './macos-notification-center'
import {
  activeNotificationsById,
  logNativeNotificationFailure,
  retainNotificationUntilRelease,
  waitForNotificationDisplay
} from './native-notification-lifecycle'
import { recordNotificationDeliveryOutcome } from './notification-permission-probe'
import { getTrustedUIRendererWindow } from './ui'

export function deliverNativeNotification(
  args: NotificationDispatchRequest,
  notificationOptions: ReturnType<typeof buildNotificationOptions>,
  settings: NotificationSettings,
  presentation?: BlockedNotificationPresentation
): NotificationDispatchResult | Promise<NotificationDispatchResult> {
  if (getEffectiveNotificationSoundId(settings) !== 'system') {
    notificationOptions.silent = true
  }
  const notification = new Notification({
    ...notificationOptions,
    ...(presentation ? { id: presentation.id } : macosNotificationIdentity(args))
  })
  const notificationId = presentation?.id ?? args.notificationId
  if (notificationId) {
    const previous = activeNotificationsById.get(notificationId)
    if (previous) {
      previous.notification.close()
      previous.release()
    }
  }

  // Retain the notification and click handler through display lifetime.
  let clickHandler: (() => void) | null = null
  let failedHandler: ((_event: unknown, error?: string) => void) | null = null
  const entryForId: { notification: Notification; release: () => void } | null = notificationId
    ? { notification, release: () => {} }
    : null
  const release = retainNotificationUntilRelease(
    notification,
    () => {
      if (clickHandler) {
        notification.removeListener('click', clickHandler)
        clickHandler = null
      }
      if (failedHandler) {
        notification.removeListener('failed', failedHandler)
        failedHandler = null
      }
      if (notificationId && activeNotificationsById.get(notificationId) === entryForId) {
        activeNotificationsById.delete(notificationId)
      }
      presentation?.onClose()
    },
    Boolean(presentation)
  )
  if (entryForId && notificationId) {
    entryForId.release = release
    activeNotificationsById.set(notificationId, entryForId)
  }

  failedHandler = (_event, error) => {
    // Release immediately on macOS delivery/signing failure instead of waiting for retention expiry.
    logNativeNotificationFailure(args.source, error)
    // Feed permission-card fallback evidence.
    recordNotificationDeliveryOutcome('failed')
    release()
  }
  notification.on('failed', failedHandler)

  const hasClickTarget =
    args.worktreeId &&
    (args.worktreeId.includes('::') || (args.paneKey && parsePaneKey(args.paneKey)))
  if (presentation || hasClickTarget) {
    clickHandler = () => {
      const target = presentation ? presentation.getClickTarget() : args
      if (!presentation) {
        release()
      }
      const win = getTrustedUIRendererWindow()
      if (!win || win.isDestroyed()) {
        return
      }
      if (process.platform === 'darwin' && !isBackgroundLaunch()) {
        app.focus({ steal: true })
      }
      safelyRevealWindow(win)
      if (!target?.worktreeId) {
        return
      }
      const worktreeId = target.worktreeId
      const paneTarget = target.paneKey ? parsePaneKey(target.paneKey) : null
      const chatTarget = target.surface === 'agent-session' ? paneTarget : null
      const repoId = worktreeId.includes('::') ? getRepoIdFromWorktreeId(worktreeId) : null
      if (repoId !== null) {
        win.webContents.send('ui:activateWorktree', { repoId, worktreeId })
      }
      if (chatTarget) {
        win.webContents.send('ui:focusEditorTab', {
          tabId: chatTarget.tabId,
          worktreeId,
          userInitiated: true
        })
        return
      }
      if (!paneTarget) {
        return
      }
      // Stable leaf IDs select the exact split pane.
      win.webContents.send('ui:focusTerminal', {
        tabId: paneTarget.tabId,
        worktreeId,
        leafId: paneTarget.leafId,
        ackPaneKeyOnSuccess: target.paneKey,
        flashFocusedPane: true,
        scrollToBottomIfOutputSinceLastView: true
      })
    }
    notification.on('click', clickHandler)
  }

  const displayConfirmation = args.requireDisplayConfirmation
    ? waitForNotificationDisplay(notification)
    : null
  notification.show()

  if (displayConfirmation) {
    return displayConfirmation.then((displayed) => {
      if (!displayed) {
        release()
        return { delivered: false, reason: 'not-displayed' }
      }
      recordNotificationDeliveryOutcome('delivered')
      return { delivered: true }
    })
  }

  return { delivered: true }
}
