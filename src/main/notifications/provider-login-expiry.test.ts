import { expect, it, vi } from 'vitest'
import type { GlobalSettings } from '../../shared/global-settings-types'
import type { RateLimitState } from '../../shared/rate-limit-types'
import { observeProviderLoginExpiry } from './provider-login-expiry'

const { show } = vi.hoisted(() => ({ show: vi.fn() }))
vi.mock('electron', () => ({
  app: { getLocale: () => 'ko' },
  Notification: class {
    static isSupported = () => true
    show = show
  }
}))
vi.mock('../runtime/runtime-machine-name', () => ({
  RuntimeMachineName: class {
    ready = async () => {}
    read = () => '시험 맥'
  }
}))

it('notifies the exact management session once per expiry and re-arms after success', async () => {
  let listener: (state: RateLimitState) => void = () => {}
  const settings = {
    activeCodexManagedAccountId: 'account',
    notifications: { enabled: true, agentLoginExpired: true }
  } as GlobalSettings
  const send = vi.fn(async (_handle: string) => ({
    accepted: true,
    bytesWritten: 1,
    handle: 'management'
  }))
  observeProviderLoginExpiry(
    {
      onStateChange: (callback) => {
        listener = callback
        return () => {}
      }
    },
    () => settings,
    {
      listTerminals: vi.fn(
        async () =>
          ({
            terminals: [
              {
                tabName: '[RUNNERS] 시험 맥',
                handle: 'management',
                connected: true,
                writable: true
              },
              { tabName: '[RUNNERS] 다른 맥', handle: 'other', connected: true, writable: true }
            ],
            totalCount: 2,
            truncated: false
          }) as Awaited<
            ReturnType<Parameters<typeof observeProviderLoginExpiry>[2]['listTerminals']>
          >
      ),
      isTerminalRunningSettledPromptAgent: vi.fn(async () => true),
      sendTerminalAgentPrompt: send
    }
  )
  const expired = {
    claudeTarget: { runtime: 'host', wslDistro: null },
    codexTarget: { runtime: 'host', wslDistro: null },
    codex: { status: 'error', error: 'Please sign in again.' }
  } as RateLimitState
  listener(expired)
  listener(expired)
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1))
  expect(send.mock.calls[0][0]).toBe('management')
  expect(show).toHaveBeenCalledTimes(1)

  listener({ ...expired, codex: { ...expired.codex!, status: 'ok', error: null } })
  settings.notifications.agentLoginExpired = false
  listener(expired)
  expect(show).toHaveBeenCalledTimes(1)
  settings.notifications.agentLoginExpired = true
  listener(expired)
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2))
  expect(show).toHaveBeenCalledTimes(2)
})
