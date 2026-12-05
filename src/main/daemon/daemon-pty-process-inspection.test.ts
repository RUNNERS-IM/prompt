import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: vi.fn(() => '/tmp') } }))

import { readLegacyFreshInputAgentFromSessions } from './daemon-pty-process-inspection'
import type { SessionInfo } from './types'

function session(overrides: Partial<SessionInfo>): SessionInfo {
  return {
    sessionId: 'pty-1',
    incarnationId: 'inc-1',
    state: 'running',
    shellState: 'ready',
    isAlive: true,
    pid: 4242,
    cwd: null,
    cols: 80,
    rows: 24,
    createdAt: 0,
    ...overrides
  } as SessionInfo
}

describe('readLegacyFreshInputAgentFromSessions', () => {
  it('reads the process table from the shell pid an older daemon reports', async () => {
    const read = vi.fn(async () => 'claude')
    await expect(readLegacyFreshInputAgentFromSessions([session({})], 'pty-1', read)).resolves.toBe(
      'claude'
    )
    expect(read).toHaveBeenCalledWith(4242, 'pty-1', 'inc-1')
  })

  it('refuses a missing, exited or pid-less session without reading', async () => {
    const read = vi.fn(async () => 'claude')
    for (const sessions of [
      [],
      [session({ sessionId: 'other' })],
      [session({ isAlive: false })],
      [session({ pid: null })]
    ]) {
      await expect(readLegacyFreshInputAgentFromSessions(sessions, 'pty-1', read)).resolves.toBe(
        null
      )
    }
    expect(read).not.toHaveBeenCalled()
  })
})
