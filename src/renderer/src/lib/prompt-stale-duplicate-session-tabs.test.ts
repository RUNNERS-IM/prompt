import { describe, expect, it } from 'vitest'
import { findStaleDuplicateSessions } from './prompt-stale-duplicate-session-tabs'

const tab = (id: string, sessionId?: string) =>
  ({
    id,
    ...(sessionId ? { aiVaultTitle: { agent: 'claude', sessionId, title: 'x' } } : {})
  }) as never

const entry = (tabId: string, sessionId: string) =>
  ({
    paneKey: `${tabId}:11111111-1111-4111-8111-111111111111`,
    providerSession: { key: 'session_id', id: sessionId },
    state: 'done',
    updatedAt: 1
  }) as never

describe('findStaleDuplicateSessions', () => {
  // 2026-12-21 m1-max-1: 화면에서 잠깐 빠진 살아 있는 터미널이 다른 탭 id 로 목록에 나와, 원래 탭을 닫아 버렸다.
  it('keeps a tab whose terminal is listed as an orphan last recorded in that tab', () => {
    const result = findStaleDuplicateSessions({
      tabsByWorktree: { w: [tab('home', 'conv-1'), tab('other')] },
      liveTerminals: [
        {
          tabId: 'other',
          agentSessionId: 'conv-1',
          ptyId: 'pty-home',
          recordedPaneKey: 'home:11111111-1111-4111-8111-111111111111'
        }
      ],
      agentStatusByPaneKey: {},
      retainedAgentsByPaneKey: {}
    })
    expect(result.tabIds).toEqual([])
  })

  it('keeps a tab whose bound terminal id is still live under another tab id', () => {
    const result = findStaleDuplicateSessions({
      tabsByWorktree: { w: [tab('home', 'conv-1'), tab('other')] },
      ptyIdsByTabId: { home: ['pty-home'] },
      liveTerminals: [{ tabId: 'other', agentSessionId: 'conv-1', ptyId: 'pty-home' }],
      agentStatusByPaneKey: {},
      retainedAgentsByPaneKey: {}
    })
    expect(result.tabIds).toEqual([])
  })

  it('reads the live conversation from the runtime terminal list', () => {
    const result = findStaleDuplicateSessions({
      tabsByWorktree: { w: [tab('old', 'conv-1'), tab('new')] },
      liveTerminals: [{ tabId: 'new', agentSessionId: 'conv-1' }],
      agentStatusByPaneKey: {},
      retainedAgentsByPaneKey: {}
    })
    expect(result.tabIds).toEqual(['old'])
  })

  it('closes a dead tab whose conversation was reopened in a live tab', () => {
    const result = findStaleDuplicateSessions({
      tabsByWorktree: { w: [tab('old', 'conv-1'), tab('new')] },
      liveTerminals: [{ tabId: 'new' }],
      agentStatusByPaneKey: { 'new:11111111-1111-4111-8111-111111111111': entry('new', 'conv-1') },
      retainedAgentsByPaneKey: {}
    })
    expect(result.tabIds).toEqual(['old'])
  })

  it('leaves a dead tab alone when nothing live carries its conversation', () => {
    const result = findStaleDuplicateSessions({
      tabsByWorktree: { w: [tab('old', 'conv-1'), tab('new', 'conv-2')] },
      liveTerminals: [{ tabId: 'new' }],
      agentStatusByPaneKey: {},
      retainedAgentsByPaneKey: {}
    })
    expect(result.tabIds).toEqual([])
  })

  it('never closes a tab with a live terminal, even when two live tabs share a conversation', () => {
    const result = findStaleDuplicateSessions({
      tabsByWorktree: { w: [tab('a', 'conv-1'), tab('b', 'conv-1')] },
      liveTerminals: [{ tabId: 'a' }, { tabId: 'b' }],
      agentStatusByPaneKey: {},
      retainedAgentsByPaneKey: {}
    })
    expect(result.tabIds).toEqual([])
  })

  it('dismisses a kept row of a closed window whose conversation is live elsewhere', () => {
    const result = findStaleDuplicateSessions({
      tabsByWorktree: { w: [tab('new', 'conv-1')] },
      liveTerminals: [{ tabId: 'new' }],
      agentStatusByPaneKey: {},
      retainedAgentsByPaneKey: {
        'gone:11111111-1111-4111-8111-111111111111': {
          entry: entry('gone', 'conv-1'),
          tab: { id: 'gone' }
        } as never
      }
    })
    expect(result.retainedPaneKeys).toEqual(['gone:11111111-1111-4111-8111-111111111111'])
  })

  it('reads an old tab conversation from the records saved at quit', () => {
    const result = findStaleDuplicateSessions({
      tabsByWorktree: { w: [tab('old'), tab('new')] },
      liveTerminals: [{ tabId: 'new', agentSessionId: 'conv-1' }],
      agentStatusByPaneKey: {},
      retainedAgentsByPaneKey: {},
      sleepingAgentSessionsByPaneKey: {
        'old:11111111-1111-4111-8111-111111111111': {
          paneKey: 'old:11111111-1111-4111-8111-111111111111',
          tabId: 'old',
          providerSession: { key: 'session_id', id: 'conv-1' }
        } as never
      }
    })
    expect(result.tabIds).toEqual(['old'])
  })
})
