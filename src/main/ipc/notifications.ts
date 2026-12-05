import { BrowserWindow, Notification, ipcMain, powerMonitor } from 'electron'
import { readDesktopAwayState } from '../notifications/desktop-away-state'
import type { Store } from '../persistence'
import type {
  NotificationDeliveryProbeResult,
  NotificationDismissResult,
  NotificationDispatchRequest,
  NotificationDispatchResult,
  NotificationPermissionStatusResult,
  StructuredNotificationRead
} from '../../shared/notification-settings-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { readNotificationAuthorizationStatus } from './notification-authorization-status'
import { setTrayAttention } from '../tray/system-tray'
import { isMainWindowVisible } from '../window/main-window-visibility'
import { activeNotificationsById } from './native-notification-lifecycle'
import { deliverNativeNotification } from './native-notification-delivery'
import { removeReadMacosNotifications } from './macos-notification-center'
import { translateMain } from '../i18n/main-i18n'
import { createMacosBlockedNotificationBatch } from '../notifications/macos-blocked-notification-batch'
import { createNotificationDeliveryService } from '../notifications/notification-delivery-service'
import { createAnnouncedNotificationRegistry } from '../notifications/announced-notification-registry'
import { registerNotificationSoundHandlers } from './notification-sound-ipc'
import { openNotificationSystemSettings } from './notification-system-settings-link'
import { isStructuredAttentionRead } from '../../shared/agent-session-attention'
import { isAgentSessionExecutionLocation } from '../../shared/agent-session-record'
import {
  getLastObservedDeliveryOutcome,
  hasTriggeredPermissionDialogThisSession,
  probeNotificationDelivery,
  recordNotificationDeliveryOutcome,
  resetNotificationPermissionEvidence
} from './notification-permission-probe'

export function registerNotificationHandlers(store: Store, runtime?: OrcaRuntimeService): void {
  ipcMain.removeHandler('notifications:getDesktopAwayState')
  ipcMain.handle('notifications:getDesktopAwayState', () => readDesktopAwayState(powerMonitor))
  resetNotificationPermissionEvidence()

  ipcMain.removeHandler('notifications:openSystemSettings')
  ipcMain.removeHandler('notifications:getPermissionStatus')
  ipcMain.removeHandler('notifications:probeDelivery')
  ipcMain.handle('notifications:openSystemSettings', (): void => {
    openNotificationSystemSettings()
  })

  // Keep the legacy status surface observational; native authorization is read by onboarding below.
  const getPermissionStatus = (): NotificationPermissionStatusResult => ({
    supported: Notification.isSupported(),
    platform: process.platform,
    requested: store.getUI().notificationPermissionRequested === true
  })

  ipcMain.handle('notifications:getPermissionStatus', getPermissionStatus)
  ipcMain.handle(
    'notifications:probeDelivery',
    async (_event, args?: { force?: boolean }): Promise<NotificationDeliveryProbeResult> => {
      // First-use permission onboarding is macOS-only.
      if (process.platform !== 'darwin' || !Notification.isSupported()) {
        return { state: 'unsupported', authoritative: false }
      }
      // Record prompting intent so startup registration cannot trigger a second prompt.
      if (store.getUI().notificationPermissionRequested !== true) {
        store.updateUI({ notificationPermissionRequested: true })
      }
      // Prefer silent native reads so System Settings changes are visible without probe banners.
      const authorization = await readNotificationAuthorizationStatus()
      if (authorization === 'authorized') {
        recordNotificationDeliveryOutcome('delivered')
        return { state: 'delivered', authoritative: true }
      }
      if (authorization === 'denied') {
        recordNotificationDeliveryOutcome('failed')
        return { state: 'blocked', authoritative: true }
      }
      if (authorization === 'not-determined') {
        // Trigger the first-use presenter once, then report awaiting-decision.
        if (!hasTriggeredPermissionDialogThisSession()) {
          void probeNotificationDelivery()
        }
        return { state: 'awaiting-decision', authoritative: true }
      }
      // Without native evidence, cache scheduling probes within the session to avoid repeat banners.
      const lastObservedDeliveryOutcome = getLastObservedDeliveryOutcome()
      if (!args?.force && lastObservedDeliveryOutcome !== null) {
        return {
          state: lastObservedDeliveryOutcome === 'delivered' ? 'delivered' : 'blocked',
          authoritative: false
        }
      }
      return probeNotificationDelivery()
    }
  )

  const announced = createAnnouncedNotificationRegistry()
  const blockedBatch =
    process.platform === 'darwin'
      ? createMacosBlockedNotificationBatch({
          now: Date.now,
          title: (count) =>
            translateMain(
              'notifications.blockedBatch.title',
              '{{count}} sessions are waiting for an answer'
            ).replace('{{count}}', String(count)),
          show: async (request, options, settings, presentation) => {
            const authorization = await readNotificationAuthorizationStatus()
            if (!presentation.getClickTarget()) {
              return { delivered: false, reason: 'processed' }
            }
            if (authorization === 'denied' || authorization === 'not-determined') {
              recordNotificationDeliveryOutcome('failed')
              return { delivered: false, reason: 'blocked-by-system' }
            }
            return deliverNativeNotification(request, options, settings, presentation)
          },
          remove: (id) => {
            const entry = activeNotificationsById.get(id)
            entry?.notification.close()
            entry?.release()
            Notification.remove([id])
          }
        })
      : undefined

  ipcMain.removeHandler('notifications:dismiss')
  ipcMain.handle(
    'notifications:dismiss',
    (
      _event,
      ids: string[],
      paneKeys?: string[],
      reads?: StructuredNotificationRead[]
    ): NotificationDismissResult => {
      const uniqueIds = new Set(
        ids.filter(
          (id): id is string =>
            typeof id === 'string' &&
            id.length > 0 &&
            !id.startsWith('agent-attention:') &&
            !announced.isBounded(id)
        )
      )
      blockedBatch?.read(uniqueIds)
      const genericMobileIds = new Set(uniqueIds)
      // Positioned structured alerts need the journal boundary; pane-wide reads retire the rest.
      for (const paneKey of Array.isArray(paneKeys) ? paneKeys : []) {
        if (typeof paneKey === 'string') {
          const read = Array.isArray(reads)
            ? reads.find((item) => isStructuredAttentionRead(item) && item.paneKey === paneKey)
            : undefined
          blockedBatch?.read(uniqueIds, paneKey, read)
          const retired = announced.take(paneKey, read)
          for (const entry of retired) {
            uniqueIds.add(entry.id)
            if (!entry.origin) {
              genericMobileIds.add(entry.id)
            }
          }
          removeReadMacosNotifications(paneKey, retired)
          if (read) {
            runtime?.retireStructuredAttention(read)
          }
        }
      }
      let dismissed = 0
      for (const id of uniqueIds) {
        const entry = activeNotificationsById.get(id)
        if (entry) {
          entry.notification.close()
          entry.release()
          dismissed += 1
        }
        if (genericMobileIds.has(id)) {
          runtime?.dismissMobileNotification(id)
        }
      }
      return { dismissed }
    }
  )

  const deliveryService = createNotificationDeliveryService({
    readNotificationSettings: () => store.getSettings().notifications,
    findActiveWindow: () =>
      BrowserWindow.getAllWindows().find((window) => !window.isDestroyed()) ?? null,
    isWindowVisible: isMainWindowVisible,
    setTrayAttention,
    isNotificationSupported: () => Notification.isSupported(),
    dispatchMobileNotification: runtime
      ? (payload) => runtime.dispatchMobileNotification(payload)
      : null,
    readAuthorizationStatus: readNotificationAuthorizationStatus,
    recordDeliveryOutcome: recordNotificationDeliveryOutcome,
    deliverNative: deliverNativeNotification,
    queueBlocked: blockedBatch?.enqueue,
    platform: process.platform,
    now: () => Date.now(),
    recordAnnounced: (request) => {
      if (request.paneKey && request.notificationId) {
        announced.record(request.paneKey, request.notificationId, request.structuredOrigin)
      }
    }
  })

  // A cleared remote prompt must also retire alerts forwarded to this desktop's phones.
  ipcMain.removeHandler('notifications:settleStructuredPrompts')
  ipcMain.handle(
    'notifications:settleStructuredPrompts',
    (_event, scope: unknown, sessionId: unknown): void => {
      if (isAgentSessionExecutionLocation(scope) && typeof sessionId === 'string' && sessionId) {
        runtime?.reconcileStructuredPromptAttention({ scope, sessionId, pendingPromptIds: [] })
      }
    }
  )

  ipcMain.removeHandler('notifications:closeBlockedPanes')
  ipcMain.handle('notifications:closeBlockedPanes', (_event, paneKeys: unknown) => {
    if (Array.isArray(paneKeys)) {
      blockedBatch?.closePanes(paneKeys.filter((key): key is string => typeof key === 'string'))
    }
  })
  ipcMain.removeHandler('notifications:settleBlockedTerminal')
  ipcMain.handle('notifications:settleBlockedTerminal', (_event, id: unknown) => {
    if (typeof id === 'string') {
      blockedBatch?.read(new Set([id]))
    }
  })
  ipcMain.removeHandler('notifications:settleBlockedPrompt')
  ipcMain.handle(
    'notifications:settleBlockedPrompt',
    (_event, scope: unknown, sessionId: unknown, through: unknown) => {
      if (
        isAgentSessionExecutionLocation(scope) &&
        typeof sessionId === 'string' &&
        typeof through === 'number' &&
        Number.isFinite(through)
      ) {
        blockedBatch?.settleStructured(scope, sessionId, through)
      }
    }
  )

  ipcMain.removeHandler('notifications:dispatch')
  ipcMain.handle(
    'notifications:dispatch',
    (
      _event,
      args: NotificationDispatchRequest
    ): NotificationDispatchResult | Promise<NotificationDispatchResult> =>
      deliveryService.dispatch(args)
  )

  registerNotificationSoundHandlers(store)
}
