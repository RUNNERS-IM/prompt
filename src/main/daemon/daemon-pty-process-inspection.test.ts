import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: vi.fn(() => '/tmp') } }))

import { withLegacyFreshInputAgent } from './daemon-pty-process-inspection'
import { clientOnlyUnverifiableInspection } from '../../shared/terminal-process-inspection'

describe('withLegacyFreshInputAgent', () => {
  it('uses the foreground process when an older daemon omits freshInputAgent', () => {
    expect(
      withLegacyFreshInputAgent(
        { foregroundProcess: 'claude', hasChildProcesses: true },
        { freshInputAgent: true }
      ).freshInputAgent
    ).toBe('claude')
    expect(
      withLegacyFreshInputAgent(
        { foregroundProcess: null, hasChildProcesses: false },
        { freshInputAgent: true }
      ).freshInputAgent
    ).toBeNull()
  })

  it('keeps a value the daemon reported, even null', () => {
    expect(
      withLegacyFreshInputAgent(
        { foregroundProcess: 'claude', hasChildProcesses: true, freshInputAgent: null },
        { freshInputAgent: true }
      ).freshInputAgent
    ).toBeNull()
  })

  it('leaves other inspections untouched', () => {
    const plain = { foregroundProcess: 'claude', hasChildProcesses: true }
    expect(withLegacyFreshInputAgent(plain, undefined)).toBe(plain)
    const unverifiable = clientOnlyUnverifiableInspection('old_host')
    expect(withLegacyFreshInputAgent(unverifiable, { freshInputAgent: true })).toBe(unverifiable)
  })
})
