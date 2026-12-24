import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  Notification: { isSupported: () => false },
  app: { isPackaged: false }
}))

const { heldDuplicates, parseSweepItems } = await import('./prompt-session-sweep')

describe('prompt session sweep', () => {
  it('dedupe --json 출력에서 줄을 읽고, 못 읽으면 빈 목록', () => {
    const stdout = JSON.stringify({
      ok: true,
      result: { items: [{ id: 'a', name: 'x', outcome: 'closed' }], dryRun: false }
    })
    expect(parseSweepItems(stdout)).toEqual([{ id: 'a', name: 'x', outcome: 'closed' }])
    expect(parseSweepItems('not json')).toEqual([])
  })

  it('일하는 중 · 글이 있어 남긴 창만 알림 대상', () => {
    expect(
      heldDuplicates([
        { id: 'a', name: 'a', outcome: 'held', reason: 'busy' },
        { id: 'b', name: 'b', outcome: 'held', reason: 'caller' },
        { id: 'c', name: 'c', outcome: 'held', reason: 'draft' },
        { id: 'd', name: 'd', outcome: 'closed' }
      ]).map((item) => item.id)
    ).toEqual(['a', 'c'])
  })
})
