import { describe, expect, it, vi } from 'vitest'
import { RuntimeClientError } from './runtime-client'
import {
  callWaitingForHumanTyping,
  HUMAN_TYPING_MAX_WAIT_MS,
  HUMAN_TYPING_RETRY_MS
} from './human-typing-wait'

const typing = () => new RuntimeClientError('terminal_user_typing', 'terminal_user_typing')

describe('callWaitingForHumanTyping', () => {
  it('사람이 다 쓸 때까지 기다렸다 보낸다', async () => {
    let clock = 0
    const call = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(typing())
      .mockRejectedValueOnce(typing())
      .mockResolvedValueOnce('sent')
    const notify = vi.fn()
    const result = await callWaitingForHumanTyping(call, {
      now: () => clock,
      sleep: async (ms) => {
        clock += ms
      },
      notify
    })
    expect(result).toBe('sent')
    expect(call).toHaveBeenCalledTimes(3)
    expect(clock).toBe(2 * HUMAN_TYPING_RETRY_MS)
    expect(notify).toHaveBeenCalledTimes(1)
  })

  it('10분이 지나면 보내지 않고 끝낸다', async () => {
    let clock = 0
    const call = vi.fn<() => Promise<string>>().mockRejectedValue(typing())
    await expect(
      callWaitingForHumanTyping(call, {
        now: () => clock,
        sleep: async (ms) => {
          clock += ms
        },
        notify: () => {}
      })
    ).rejects.toMatchObject({ code: 'terminal_user_typing' })
    expect(clock).toBeGreaterThanOrEqual(HUMAN_TYPING_MAX_WAIT_MS)
  })

  it('다른 오류는 그대로 낸다', async () => {
    const call = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(new RuntimeClientError('agent_not_running', 'x'))
    await expect(callWaitingForHumanTyping(call, { notify: () => {} })).rejects.toMatchObject({
      code: 'agent_not_running'
    })
    expect(call).toHaveBeenCalledTimes(1)
  })
})
