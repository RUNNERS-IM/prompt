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
