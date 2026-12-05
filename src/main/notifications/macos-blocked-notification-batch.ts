import { createHash, randomUUID } from 'node:crypto'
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

function blockedIdentity(request: NotificationDispatchRequest): string {
  const origin = request.structuredOrigin
  const details =
    origin?.cause.kind === 'prompt'
      ? [origin.scope, origin.sessionId, origin.cause.promptId]
      : request.agentPrompt ||
          request.agentToolName ||
          request.agentToolInput ||
          request.agentLastAssistantMessage
        ? [
            request.agentState,
            request.agentPrompt,
            request.agentToolName,
            request.agentToolInput,
            request.agentLastAssistantMessage
          ]
        : [request.agentState, request.notificationId]
  return createHash('sha256')
    .update(JSON.stringify([request.paneKey, request.executionHost, details]))
    .digest('hex')
}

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
  const active = new Map<string, { request: NotificationDispatchRequest; ids: Set<string> }>()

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
    const sessions = new Map(entries.map((alert) => [alert.request.paneKey, alert]))
    const options =
      sessions.size === 1
        ? first.options
        : {
            ...first.options,
            title: deps.title(sessions.size),
            body: [...sessions.values()]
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
          for (const [key, alert] of window.alerts) {
            if (active.get(key)?.request === alert.request) {
              active.delete(key)
            }
          }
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
        for (const [key, alert] of window.alerts) {
          if (active.get(key)?.request === alert.request) {
            active.delete(key)
          }
        }
        for (const alert of entries) {
          alert.reject(error)
        }
      })
  }

  function retire(matches: Retire): void {
    for (const [key, { request }] of active) {
      if (matches(request)) {
        active.delete(key)
      }
    }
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
      const key = blockedIdentity(request)
      const existing = active.get(key)
      if (existing) {
        if (request.notificationId) {
          existing.ids.add(request.notificationId)
        }
        return Promise.resolve({ delivered: false, reason: 'batched' })
      }
      active.set(key, {
        request,
        ids: new Set(request.notificationId ? [request.notificationId] : [])
      })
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
      return new Promise((resolve, reject) => {
        alerts.set(key, { request, options, settings, resolve, reject })
      })
    },
    read(ids: ReadonlySet<string>, paneKey?: string, read?: StructuredAttentionRead): void {
      const matched = new Set(
        [...active]
          .filter(([, entry]) => [...entry.ids].some((id) => ids.has(id)))
          .map(([key]) => key)
      )
      retire((request) =>
        request.structuredOrigin
          ? request.paneKey === paneKey &&
            read !== undefined &&
            attentionOriginWasRead(request.structuredOrigin, read)
          : matched.has(blockedIdentity(request)) ||
            (request.notificationId !== undefined && ids.has(request.notificationId))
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
