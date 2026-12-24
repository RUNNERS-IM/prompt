import { describe, expect, it } from 'vitest'
import type { RuntimeTerminalSummary } from '../../shared/runtime-terminal-contracts'
import {
  sleepingSessionLines,
  sleepingTabs,
  withSleepingTabs,
  type SavedTab
} from './prompt-session-saved-tabs'

const live = (overrides: Partial<RuntimeTerminalSummary>): RuntimeTerminalSummary => ({
  handle: 'term_a',
  ptyId: 'pty-a',
  worktreeId: 'wt',
  worktreePath: '/w',
  branch: 'main',
  tabId: 'tab-a',
  leafId: 'leaf',
  title: null,
  connected: true,
  writable: true,
  lastOutputAt: null,
  preview: '',
  agentSessionId: 'conv-a',
  ...overrides
})
const tab = (overrides: Partial<SavedTab> & { tabId: string }): SavedTab => ({
  worktreeId: 'wt',
  title: overrides.tabId,
  ptyIds: [],
  conversationIds: ['conv-x'],
  ...overrides
})

describe('saved tabs', () => {
  it('살아 있는 터미널이 붙지 않고 대화를 든 탭만 잠든 탭이다', () => {
    const tabs = [
      tab({ tabId: 'tab-a', ptyIds: ['pty-a'], conversationIds: ['conv-a'] }),
      tab({ tabId: 'tab-sleep', ptyIds: ['pty-old'] }),
      tab({ tabId: 'tab-shell', conversationIds: [] })
    ]
    expect(sleepingTabs(tabs, [live({})]).map((t) => t.tabId)).toEqual(['tab-sleep'])
  })

  it('목록에는 다른 곳에서 돌지 않는 잠든 탭만 대화 번호와 함께 보인다', () => {
    const tabs = [
      tab({ tabId: 'tab-sleep', title: '[PUDDING] 홈' }),
      tab({ tabId: 'tab-dup', conversationIds: ['conv-a'] })
    ]
    expect(sleepingSessionLines(tabs, [live({})])).toEqual([
      { name: '[PUDDING] 홈', resumeId: 'conv-x', tabId: 'tab-sleep' }
    ])
    expect(withSleepingTabs('TABLE', [{ name: '[PUDDING] 홈', resumeId: 'conv-x' }])).toContain(
      'Sleeping tabs'
    )
    expect(withSleepingTabs('TABLE', [])).toBe('TABLE')
  })
})
