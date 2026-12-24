import { afterEach, describe, expect, it, vi } from 'vitest'

const probe = vi.hoisted(() => vi.fn())
vi.mock('./claude-running-session-probe', () => ({ probeClaudeRunningSessions: probe }))

import {
  isClaudeConversationRunning,
  resetClaudeRunningSessionCacheForTests,
  runningClaudeSessionIdForPane
} from './claude-running-session-cache'

const row = {
  paneKey: 'tab-old:11111111-1111-4111-8111-111111111111',
  pid: 42,
  configDir: '/profiles/a/home',
  sessionId: 'conv-1',
  cwd: '/work'
}
const dirs = async () => ['/profiles/a/home']

describe('isClaudeConversationRunning', () => {
  afterEach(() => {
    resetClaudeRunningSessionCacheForTests()
    probe.mockReset()
  })

  it('탭과 떨어진 프로세스라도 같은 대화를 돌리면 true', async () => {
    probe.mockResolvedValue({ sessions: [row] })
    expect(await isClaudeConversationRunning('conv-1', dirs, 1_000)).toBe(true)
    expect(await isClaudeConversationRunning('conv-2', dirs, 1_000)).toBe(false)
    expect(runningClaudeSessionIdForPane(row.paneKey)).toBe('conv-1')
  })

  it('한꺼번에 여러 칸이 물어도 2초 안에는 ps 를 한 번만 읽는다', async () => {
    probe.mockResolvedValue({ sessions: [] })
    await Promise.all([
      isClaudeConversationRunning('a', dirs, 1_000),
      isClaudeConversationRunning('b', dirs, 1_500),
      isClaudeConversationRunning('c', dirs, 2_999)
    ])
    expect(probe).toHaveBeenCalledTimes(1)
    await isClaudeConversationRunning('d', dirs, 3_000)
    expect(probe).toHaveBeenCalledTimes(2)
  })

  it('ps 를 못 읽으면 null', async () => {
    probe.mockResolvedValue(null)
    expect(await isClaudeConversationRunning('conv-1', dirs, 1_000)).toBeNull()
  })
})
