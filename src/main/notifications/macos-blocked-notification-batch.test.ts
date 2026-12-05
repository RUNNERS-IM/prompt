import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NotificationSettings } from '../../shared/notification-settings-types'
import { createMacosBlockedNotificationBatch } from './macos-blocked-notification-batch'

const settings: NotificationSettings = {
  enabled: true,
  agentTaskComplete: true,
  terminalBell: true,
  suppressWhenFocused: true,
  customSoundId: 'system',
  customSoundPath: null,
  customSoundVolume: 1,
  mutedNotificationSourceIds: [],
  notifyHiddenWorkspaces: true
}
const options = { title: '기존 제목', body: '기존 본문' }
const request = (paneKey: string, notificationId = paneKey) => ({
  paneKey,
  notificationId,
  terminalTitle: paneKey,
  source: 'agent-task-complete' as const,
  agentState: 'blocked' as const
})
function setup() {
  const show = vi
    .fn<Parameters<typeof createMacosBlockedNotificationBatch>[0]['show']>()
    .mockResolvedValue({ delivered: true })
  const remove = vi.fn()
  const batch = createMacosBlockedNotificationBatch({
    now: Date.now,
    show,
    remove,
    title: (count) => `세션 ${count}개가 답을 기다립니다`
  })
  return { ...batch, show, remove }
}

describe('macOS blocked session notifications', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('shows the original copy if only one session is waiting', async () => {
    const batch = setup()
    const result = batch.enqueue(request('가'), options, settings)
    await vi.advanceTimersByTimeAsync(29_999)
    expect(batch.show).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(batch.show.mock.calls[0]?.[1]).toEqual(options)
    await expect(result).resolves.toEqual({ delivered: true })
  })

  it('coalesces three sessions at the first deadline and counts a repeat once', async () => {
    const batch = setup()
    void batch.enqueue({ ...request('처음'), agentPrompt: '같은 질문' }, options, settings)
    await vi.advanceTimersByTimeAsync(10_000)
    void batch.enqueue(request('둘째'), options, settings)
    void batch.enqueue({ ...request('처음', '반복'), agentPrompt: '같은 질문' }, options, settings)
    await vi.advanceTimersByTimeAsync(14_000)
    void batch.enqueue(request('셋째'), options, settings)
    await vi.advanceTimersByTimeAsync(6_000)
    expect(batch.show).toHaveBeenCalledOnce()
    expect(batch.show.mock.calls[0]?.[1]).toEqual({
      title: '세션 3개가 답을 기다립니다',
      body: '처음 · 둘째 · 셋째'
    })
    const { getClickTarget, id } = batch.show.mock.calls[0]![3]
    expect(getClickTarget()?.paneKey).toBe('처음')
    batch.read(new Set(['반복']))
    expect(getClickTarget()?.paneKey).toBe('둘째')
    batch.closePanes(['둘째'])
    expect(batch.remove).not.toHaveBeenCalled()
    expect(getClickTarget()?.paneKey).toBe('셋째')
    batch.read(new Set(['셋째']))
    expect(batch.remove).toHaveBeenCalledWith(id)
    expect(getClickTarget()).toBeUndefined()
    expect(batch.show).toHaveBeenCalledOnce()
  })

  it('keeps a dismissed notification quiet until the same block is processed', async () => {
    const batch = setup()
    const first = { ...request('세션', 'first'), agentToolName: 'tool', agentToolInput: 'first' }
    void batch.enqueue(first, options, settings)
    await vi.advanceTimersByTimeAsync(30_000)
    batch.show.mock.calls[0]![3].onClose()
    await expect(
      batch.enqueue({ ...first, notificationId: 'repeat' }, options, settings)
    ).resolves.toMatchObject({ reason: 'batched' })
    void batch.enqueue(
      { ...first, notificationId: 'other', agentToolInput: 'different' },
      options,
      settings
    )
    await vi.advanceTimersByTimeAsync(30_000)
    expect(batch.show).toHaveBeenCalledTimes(2)
    batch.read(new Set(['repeat']))
    void batch.enqueue({ ...first, notificationId: 'new' }, options, settings)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(batch.show).toHaveBeenCalledTimes(3)
  })

  it('starts a separate batch at exactly 30 seconds and ignores retired pending entries', async () => {
    const batch = setup()
    void batch.enqueue(request('가'), options, settings)
    const processed = batch.enqueue(request('나'), options, settings)
    batch.read(new Set(['나']))
    await expect(processed).resolves.toEqual({ delivered: false, reason: 'processed' })
    vi.setSystemTime(Date.now() + 30_000)
    void batch.enqueue(request('다'), options, settings)
    expect(batch.show.mock.calls[0]?.[0]).toMatchObject({ paneKey: '가' })
    await vi.advanceTimersByTimeAsync(30_000)
    expect(batch.show.mock.calls[1]?.[0]).toMatchObject({ paneKey: '다' })
  })

  it('leaves newer structured alerts in place after an older read or a remote settlement', async () => {
    const batch = setup()
    const scope = {
      executionHostId: 'local',
      wslDistro: null,
      workspaceId: 'workspace',
      workspaceKind: 'folder'
    } as const
    void batch.enqueue(
      {
        ...request('세션'),
        blockedAt: 30,
        structuredOrigin: {
          scope,
          sessionId: 'subject',
          cause: { kind: 'prompt', promptId: 'prompt-2' },
          journalCursor: { epoch: 'current', sequence: 20 }
        }
      },
      options,
      settings
    )
    batch.read(new Set(['세션']), '세션', {
      sessionId: 'subject',
      observedCursor: { epoch: 'current', sequence: 19 }
    })
    batch.settleStructured(scope, 'subject', 29)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(batch.show).toHaveBeenCalledOnce()
    expect(batch.remove).not.toHaveBeenCalled()
    batch.settleStructured(scope, 'subject', 30)
    expect(batch.remove).toHaveBeenCalledOnce()
  })
})
