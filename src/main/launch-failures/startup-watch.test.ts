import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StartupWatch } from './startup-watch'

const first = { paneId: 'pane-a', attemptId: 'one', commandName: 'codex', sentAt: 0, retryCount: 0 }

const shell = {
  foreground: 'shell' as const,
  outputSinceStart: [] as string[],
  userIntervened: false
}

function setup() {
  const ports = {
    read: vi.fn(async (_attempt: typeof first) => shell),
    canRetry: vi.fn(async () => true),
    retry: vi.fn(async () => ({ ...first, attemptId: 'two', sentAt: Date.now() })),
    report: vi.fn(),
    show: vi.fn()
  } satisfies ConstructorParameters<typeof StartupWatch>[0]
  return { ports, watch: new StartupWatch(ports) }
}

beforeEach(() => {
  vi.useFakeTimers({ now: 0 })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('실패한 시작 다시 켜기', () => {
  it('2분 뒤 실패를 기록하고, 20초 뒤 한 번만 다시 켠다', async () => {
    const { ports, watch } = setup()
    watch.start(first)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(ports.report).toHaveBeenCalledWith(first, 'never-started')
    expect(ports.retry).not.toHaveBeenCalled()
    expect(ports.show).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(ports.retry).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(ports.report).toHaveBeenCalledTimes(2)
    expect(ports.show).toHaveBeenCalledWith(
      expect.objectContaining({ attemptId: 'two', retryCount: 1 }),
      'never-started'
    )
    expect(ports.retry).toHaveBeenCalledTimes(1)
  })

  it('명령을 찾지 못하면 바로 안내하고 다시 켜지 않는다', async () => {
    const { ports, watch } = setup()
    ports.read.mockResolvedValueOnce({
      ...shell,
      outputSinceStart: ['zsh: command not found: codex']
    })
    watch.start(first)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(ports.show).toHaveBeenCalledWith(first, 'command-missing')
    expect(ports.retry).not.toHaveBeenCalled()
  })

  it('기다리는 사이 사용자가 새로 시작한 창에는 앞 예약이 손대지 않는다', async () => {
    const { ports, watch } = setup()
    watch.start(first)
    await vi.advanceTimersByTimeAsync(120_000)
    watch.start({ ...first, attemptId: 'manual', sentAt: Date.now() })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(ports.retry).not.toHaveBeenCalled()
    expect(ports.show).not.toHaveBeenCalled()
    watch.cancel(first.paneId)
  })
})
