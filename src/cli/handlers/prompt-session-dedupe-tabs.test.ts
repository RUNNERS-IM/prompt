import { describe, expect, it } from 'vitest'
import type { RuntimeTerminalSummary } from '../../shared/runtime-terminal-contracts'
import type { PromptTabConversationRow } from '../../shared/prompt-tab-conversations'
import { planStaleTabs } from './prompt-session-dedupe-tabs'

const WT = 'repo::/Users/runners/git/pudding'

function live(overrides: Partial<RuntimeTerminalSummary>): RuntimeTerminalSummary {
  return {
    handle: 'term_live',
    ptyId: 'pty-live',
    worktreeId: WT,
    worktreePath: '/Users/runners/git/pudding',
    branch: 'main',
    tabId: 'tab-live',
    leafId: 'leaf',
    title: '[PUDDING] 홈',
    connected: true,
    writable: true,
    lastOutputAt: null,
    preview: '',
    agentSessionId: 'conv-1',
    ...overrides
  }
}

function tab(
  overrides: Partial<PromptTabConversationRow> & { tabId: string }
): PromptTabConversationRow {
  return { title: '[PUDDING] 홈', ptyIds: [], conversationIds: ['conv-1'], ...overrides }
}

describe('planStaleTabs', () => {
  it('터미널 없이 같은 대화를 가진 다른 탭을 고른다', () => {
    const plans = planStaleTabs(
      [live({})],
      new Map([
        [
          WT,
          [
            tab({ tabId: 'tab-live', ptyIds: ['pty-live'] }),
            tab({ tabId: 'tab-stale', ptyIds: ['pty-dead'] })
          ]
        ]
      ])
    )
    expect(plans).toEqual([
      expect.objectContaining({
        tabId: 'tab-stale',
        conversationId: 'conv-1',
        liveHandle: 'term_live'
      })
    ])
  })

  it('살아 있는 터미널이 붙은 탭은 같은 대화여도 닫지 않는다', () => {
    const plans = planStaleTabs(
      [live({}), live({ handle: 'term_b', ptyId: 'pty-b', tabId: 'tab-b' })],
      new Map([[WT, [tab({ tabId: 'tab-live' }), tab({ tabId: 'tab-b', ptyIds: ['pty-b'] })]]])
    )
    expect(plans).toEqual([])
  })

  it('잠든 탭이라도 대화가 다른 곳에서 돌지 않으면 남긴다', () => {
    const plans = planStaleTabs(
      [live({})],
      new Map([[WT, [tab({ tabId: 'tab-sleep', conversationIds: ['conv-other'] })]]])
    )
    expect(plans).toEqual([])
  })

  it('끊긴 터미널은 살아 있는 것으로 치지 않는다', () => {
    const plans = planStaleTabs(
      [live({ connected: false })],
      new Map([[WT, [tab({ tabId: 'tab-stale' })]]])
    )
    expect(plans).toEqual([])
  })
})
