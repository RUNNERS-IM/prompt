import { describe, expect, it } from 'vitest'
import { planDedupe, type DedupeCandidate } from './prompt-session-dedupe'

function candidate(overrides: Partial<DedupeCandidate> & { id: string }): DedupeCandidate {
  return {
    name: `[PUDDING] ${overrides.id}`,
    agent: 'claude',
    resumeId: 'conv-1',
    orphaned: false,
    screen: 'idle',
    ...overrides
  }
}

describe('planDedupe', () => {
  it('같은 대화가 하나뿐이면 아무것도 하지 않는다', () => {
    const plan = planDedupe([
      candidate({ id: 'a', resumeId: 'conv-1' }),
      candidate({ id: 'b', resumeId: 'conv-2' })
    ])
    expect(plan).toEqual({ closeIds: [], items: [] })
  })

  it('뒤 작업을 든 세션을 남기고 쉬는 세션을 닫는다', () => {
    const plan = planDedupe([
      candidate({ id: 'new', screen: 'idle' }),
      candidate({ id: 'old', screen: 'busy', orphaned: true })
    ])
    expect(plan.closeIds).toEqual(['new'])
    expect(plan.items[0]).toMatchObject({ id: 'old', outcome: 'kept' })
    expect(plan.items[1]).toMatchObject({ id: 'new', outcome: 'would-close', keptId: 'old' })
  })

  it('둘 다 쉬면 탭에 붙은 세션을 남기고, 그것도 같으면 먼저 나온 세션을 남긴다', () => {
    expect(
      planDedupe([candidate({ id: 'loose', orphaned: true }), candidate({ id: 'tabbed' })]).closeIds
    ).toEqual(['loose'])
    expect(planDedupe([candidate({ id: 'first' }), candidate({ id: 'second' })]).closeIds).toEqual([
      'second'
    ])
  })

  it('답을 쓰는 중 · 입력칸에 글이 있는 세션은 닫을 차례여도 남긴다', () => {
    const plan = planDedupe([
      candidate({ id: 'keep', screen: 'busy' }),
      candidate({ id: 'working', screen: 'busy' }),
      candidate({ id: 'typed', screen: 'draft' }),
      candidate({ id: 'quiet', screen: 'idle' })
    ])
    expect(plan.closeIds).toEqual(['quiet'])
    expect(plan.items.filter((item) => item.outcome === 'held')).toEqual([
      expect.objectContaining({ id: 'working', reason: 'busy' }),
      expect.objectContaining({ id: 'typed', reason: 'draft' })
    ])
  })

  it('이 명령을 부른 세션은 늘 남긴다', () => {
    const plan = planDedupe(
      [candidate({ id: 'other', screen: 'busy' }), candidate({ id: 'me' })],
      'me'
    )
    expect(plan.items[0]).toMatchObject({ id: 'me', outcome: 'kept' })
    expect(plan.items[1]).toMatchObject({ id: 'other', outcome: 'held', reason: 'busy' })
    expect(plan.closeIds).toEqual([])
  })

  it('에이전트가 다르면 대화 번호가 같아도 다른 묶음이다', () => {
    const plan = planDedupe([
      candidate({ id: 'c', agent: 'claude' }),
      candidate({ id: 'x', agent: 'codex' })
    ])
    expect(plan.closeIds).toEqual([])
  })
})
