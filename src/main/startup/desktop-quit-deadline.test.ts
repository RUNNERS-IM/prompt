import { expect, it, vi } from 'vitest'
import { armQuitDeadline } from './desktop-quit-deadline'

it('bounds a stalled final flush without touching daemon sessions', () => {
  vi.useFakeTimers()
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    const exit = vi.fn()
    const stage = armQuitDeadline(exit)
    stage('telemetry')
    vi.advanceTimersByTime(24999)
    expect(exit).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(exit).toHaveBeenCalledOnce()
    expect(log).toHaveBeenCalledWith(expect.any(String), 'telemetry')
  } finally {
    log.mockRestore()
    vi.useRealTimers()
  }
})
