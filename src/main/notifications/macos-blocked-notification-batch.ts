import { randomUUID } from 'node:crypto'
import {
  attentionOriginWasRead,
  type StructuredAttentionRead
} from '../../shared/agent-session-attention'
import {
  agentSessionExecutionLocationsEqual,
  type AgentSessionExecutionLocation
} from '../../shared/agent-session-record'
import type {
  NotificationDispatchRequest,
  NotificationDispatchResult,
  NotificationSettings
} from '../../shared/notification-settings-types'
import type { buildNotificationOptions } from '../ipc/notification-options'

const WINDOW_MS = 30_000

type Options = ReturnType<typeof buildNotificationOptions>
type SessionAlert = {
  request: NotificationDispatchRequest
  options: Options
  settings: NotificationSettings
  resolve: (result: NotificationDispatchResult) => void
  reject: (error: unknown) => void
}
export type BlockedNotificationPresentation = {
  id: string
  getClickTarget: () => NotificationDispatchRequest | undefined
  onClose: () => void
}
type Retire = (request: NotificationDispatchRequest) => boolean

export function createMacosBlockedNotificationBatch(deps: {
  now: () => number
  title: (count: number) => string
  show: (
    request: NotificationDispatchRequest,
    options: Options,
    settings: NotificationSettings,
    presentation: BlockedNotificationPresentation
  ) => Promise<NotificationDispatchResult>
  remove: (id: string) => void
}) {
  type Window = {
    expiresAt: number
    timer: ReturnType<typeof setTimeout>
    alerts: Map<string, SessionAlert>
  }
  let pending: Window | undefined
  const displayed = new Map<string, Map<string, SessionAlert>>()

  function flush(window: Window): void {
    clearTimeout(window.timer)
    pending = undefined
    const entries = [...window.alerts.values()]
    const first = entries[0]
    if (!first) {
      return
    }
    const id = `blocked:${randomUUID()}`
    const getClickTarget = () => window.alerts.values().next().value?.request
    const options =
      entries.length === 1
        ? first.options
        : {
            ...first.options,
            title: deps.title(entries.length),
            body: entries
              .map(({ request }) => request.terminalTitle?.trim() || request.worktreeLabel?.trim())
              .filter(Boolean)
              .join(' · ')
          }
    displayed.set(id, window.alerts)
    void deps
      .show(first.request, options, first.settings, {
        id,
        getClickTarget,
        onClose: () => displayed.delete(id)
      })
      .then((result) => {
        if (!result.delivered) {
          displayed.delete(id)
        } else if (!displayed.has(id)) {
          // A read may land while macOS authorization is being checked.
          deps.remove(id)
        }
        first.resolve(result)
        for (const alert of entries.slice(1)) {
          alert.resolve({ delivered: false, reason: 'batched' })
        }
      })
      .catch((error: unknown) => {
        displayed.delete(id)
        for (const alert of entries) {
          alert.reject(error)
        }
      })
  }

  function retire(matches: Retire): void {
    for (const [key, alert] of pending?.alerts ?? []) {
      if (matches(alert.request)) {
        pending?.alerts.delete(key)
        alert.resolve({ delivered: false, reason: 'processed' })
      }
    }
    for (const [id, alerts] of displayed) {
      for (const [key, alert] of alerts) {
        if (matches(alert.request)) {
          alerts.delete(key)
        }
      }
      if (alerts.size === 0) {
        displayed.delete(id)
        deps.remove(id)
      }
    }
  }

  return {
    enqueue(
      request: NotificationDispatchRequest & { paneKey: string },
      options: Options,
      settings: NotificationSettings
    ): Promise<NotificationDispatchResult> {
      const now = deps.now()
      if (pending && now >= pending.expiresAt) {
        flush(pending)
      }
      if (!pending) {
        const window: Window = {
          expiresAt: now + WINDOW_MS,
          alerts: new Map(),
          timer: setTimeout(() => flush(window), WINDOW_MS)
        }
        window.timer.unref()
        pending = window
      }
      const alerts = pending.alerts
      alerts.get(request.paneKey)?.resolve({ delivered: false, reason: 'batched' })
      return new Promise((resolve, reject) => {
        alerts.set(request.paneKey, { request, options, settings, resolve, reject })
      })
    },
    read(ids: ReadonlySet<string>, paneKey?: string, read?: StructuredAttentionRead): void {
      retire((request) =>
        request.structuredOrigin
          ? request.paneKey === paneKey &&
            read !== undefined &&
            attentionOriginWasRead(request.structuredOrigin, read)
          : request.notificationId !== undefined && ids.has(request.notificationId)
      )
    },
    closePanes(paneKeys: readonly string[]): void {
      retire((request) => request.paneKey !== undefined && paneKeys.includes(request.paneKey))
    },
    settleStructured(
      scope: AgentSessionExecutionLocation,
      sessionId: string,
      through: number
    ): void {
      retire((request) => {
        const origin = request.structuredOrigin
        return (
          origin?.sessionId === sessionId &&
          agentSessionExecutionLocationsEqual(origin.scope, scope) &&
          request.blockedAt !== undefined &&
          request.blockedAt <= through
        )
      })
    }
  }
}
