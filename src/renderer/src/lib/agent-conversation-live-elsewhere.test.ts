import { describe, expect, it } from 'vitest'
import { conversationLiveInOtherTerminal } from './agent-conversation-live-elsewhere'

const row = (overrides: Record<string, unknown> = {}) => ({
  ptyId: 'pty-old',
  connected: true,
  verdict: undefined,
  agentIdentity: 'claude' as const,
  agentSessionId: 'conv-1',
  ...overrides
})

describe('conversationLiveInOtherTerminal', () => {
  it('다른 터미널이 같은 대화를 돌리면 true', () => {
    expect(conversationLiveInOtherTerminal([row()], 'claude', 'conv-1', 'pty-new')).toBe(true)
  })

  it('자기 터미널 · 꺼진 터미널 · 다른 에이전트 · 다른 대화는 세지 않는다', () => {
    const rows = [
      row({ ptyId: 'pty-new' }),
      row({ ptyId: 'a', connected: false }),
      row({ ptyId: 'b', verdict: 'exited' }),
      row({ ptyId: 'c', agentIdentity: 'codex' }),
      row({ ptyId: 'd', agentSessionId: 'conv-2' })
    ]
    expect(conversationLiveInOtherTerminal(rows as never, 'claude', 'conv-1', 'pty-new')).toBe(
      false
    )
  })

  it('목록을 못 읽으면 null, 대화 번호가 없으면 false', () => {
    expect(conversationLiveInOtherTerminal(null, 'claude', 'conv-1', 'pty-new')).toBeNull()
    expect(conversationLiveInOtherTerminal([row()], 'claude', undefined, 'pty-new')).toBe(false)
  })
})
