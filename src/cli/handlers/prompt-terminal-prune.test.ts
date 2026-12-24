import { describe, expect, it } from 'vitest'
import { pruneProcessVerdict, pruneRowVerdict } from './prompt-terminal-prune'

const HOUR = 3_600_000
const now = 100 * HOUR
const options = { caller: 'me', now, idleMs: 6 * HOUR }
const row = (overrides: Record<string, unknown> = {}) => ({
  handle: 't1',
  connected: true,
  verdict: undefined,
  agentIdentity: undefined,
  lastOutputAt: now - 7 * HOUR,
  ...overrides
})

describe('pruneRowVerdict', () => {
  it('에이전트 터미널 · 꺼진 터미널은 목록에서 뺀다', () => {
    expect(pruneRowVerdict(row({ agentIdentity: 'claude' }) as never, options)).toBe('ignore')
    expect(pruneRowVerdict(row({ connected: false }) as never, options)).toBe('ignore')
    expect(pruneRowVerdict(row({ verdict: 'exited' }) as never, options)).toBe('ignore')
  })

  it('부른 터미널 · 최근 출력 · 출력 시각 없음은 남긴다', () => {
    expect(pruneRowVerdict(row({ handle: 'me' }) as never, options)).toBe('caller')
    expect(pruneRowVerdict(row({ lastOutputAt: now - HOUR }) as never, options)).toBe('recent')
    expect(pruneRowVerdict(row({ lastOutputAt: null }) as never, options)).toBe('recent')
  })

  it('6시간 넘게 쉰 셸 터미널은 프로세스를 더 본다', () => {
    expect(pruneRowVerdict(row() as never, options)).toBeNull()
  })
})

describe('pruneProcessVerdict', () => {
  it('셸만 떠 있고 밑에 도는 것이 없을 때만 닫는다', () => {
    expect(
      pruneProcessVerdict({
        foregroundProcess: 'zsh',
        hasChildProcesses: false,
        childProcessEvidence: 'no-children'
      })
    ).toBeNull()
  })

  it('셸이 아닌 프로그램 · 밑에 도는 프로세스가 있으면 남긴다', () => {
    expect(pruneProcessVerdict({ foregroundProcess: 'vim', hasChildProcesses: false })).toBe('busy')
    expect(pruneProcessVerdict({ foregroundProcess: 'zsh', hasChildProcesses: true })).toBe('busy')
  })

  it('확인할 수 없으면 남긴다', () => {
    expect(pruneProcessVerdict(null)).toBe('unreadable')
    expect(
      pruneProcessVerdict({
        foregroundProcess: null,
        hasChildProcesses: false,
        verdict: 'unverifiable',
        reason: 'timeout'
      })
    ).toBe('unreadable')
    expect(
      pruneProcessVerdict({
        foregroundProcess: 'zsh',
        hasChildProcesses: false,
        childProcessEvidence: 'unverifiable'
      })
    ).toBe('unreadable')
  })
})
