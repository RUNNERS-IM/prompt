import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../agent-hooks/server', () => ({
  agentHookServer: { forgetRefusedPaneResume: vi.fn() }
}))
vi.mock('../../../claude-accounts/claude-running-session-cache', () => ({
  isClaudeConversationRunning: vi.fn(async () => false)
}))

import { refuseIfConversationRunning } from './saved-resume-live-conversation'

const providerSession = { key: 'claude-session-id', id: 'conv-1' } as never

function launch() {
  return {
    args: {
      command: 'claude --resume conv-1',
      launchAgent: 'claude' as const,
      resumeProviderSession: providerSession
    },
    options: {
      command: 'claude --resume conv-1',
      launchAgent: 'claude' as const,
      resumeProviderSession: providerSession,
      startupCommandDelivery: 'shell-ready'
    }
  }
}

const admitted = { verdict: 'admitted' as const, refused: { agent: 'claude', providerSession } }

describe('refuseIfConversationRunning', () => {
  it('다른 프로세스가 같은 대화를 돌리면 자동 복원을 거절하고 명령을 뺀다', async () => {
    const { args, options } = launch()
    const result = await refuseIfConversationRunning(admitted, args, options, async () => true)
    expect(result).toMatchObject({ verdict: 'unverifiable', refused: { agent: 'claude' } })
    expect(args.command).toBeUndefined()
    expect(options.command).toBeUndefined()
    expect(options.startupCommandDelivery).toBeUndefined()
  })

  it('돌고 있지 않거나 ps 를 못 읽으면 그대로 둔다', async () => {
    for (const running of [false, null]) {
      const { args, options } = launch()
      const result = await refuseIfConversationRunning(admitted, args, options, async () => running)
      expect(result).toBe(admitted)
      expect(args.command).toBe('claude --resume conv-1')
    }
  })

  it('이미 거절됐거나 판정이 없으면(사람이 연 다시 열기) 묻지도 않는다', async () => {
    const probe = vi.fn(async () => true)
    const refused = { verdict: 'chat-home' as const, refused: admitted.refused }
    const { args, options } = launch()
    expect(await refuseIfConversationRunning(refused, args, options, probe)).toBe(refused)
    expect(await refuseIfConversationRunning(null, args, options, probe)).toBeNull()
    expect(probe).not.toHaveBeenCalled()
  })
})
