import { describe, expect, it } from 'vitest'
import type { WorkspaceSessionState } from '../../../../shared/workspace-session-state-types'
import { promptTabConversationRows } from './prompt-tab-conversations'

describe('promptTabConversationRows', () => {
  it('탭마다 터미널 id 와 잠든 칸 · 제목 기록의 대화 번호를 모은다', () => {
    const session = {
      tabsByWorktree: {
        wt: [
          {
            id: 'tab-a',
            ptyId: 'pty-a',
            title: 'Terminal 1',
            customTitle: '[PUDDING] 홈',
            aiVaultTitle: { agent: 'claude', sessionId: 'conv-title', title: '[PUDDING] 홈' }
          }
        ]
      },
      terminalLayoutsByTabId: { 'tab-a': { ptyIdsByLeafId: { leaf: 'pty-b' } } },
      sleepingAgentSessionsByPaneKey: {
        'tab-a:leaf': { tabId: 'tab-a', providerSession: { key: 'session_id', id: 'conv-sleep' } },
        'tab-x:leaf': { tabId: 'tab-x', providerSession: { key: 'session_id', id: 'conv-x' } }
      }
    } as unknown as WorkspaceSessionState
    expect(promptTabConversationRows(session, 'wt')).toEqual([
      {
        tabId: 'tab-a',
        title: '[PUDDING] 홈',
        ptyIds: ['pty-b', 'pty-a'],
        conversationIds: ['conv-sleep', 'conv-title']
      }
    ])
    expect(promptTabConversationRows(null, 'wt')).toEqual([])
  })
})
