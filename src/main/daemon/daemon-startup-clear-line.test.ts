import { describe, expect, it } from 'vitest'
import { startupCommandForDaemon } from './daemon-startup-clear-line'

describe('startupCommandForDaemon', () => {
  it('drops Ctrl-U for a daemon older than 2.6.120501', () => {
    expect(startupCommandForDaemon('\x15claude --resume a', '2.6.111602')).toBe('claude --resume a')
    expect(startupCommandForDaemon('\x15\x15claude --resume a', '2.6.111602')).toBe(
      'claude --resume a'
    )
  })

  it('drops Ctrl-U when the daemon version is unknown', () => {
    expect(startupCommandForDaemon('\x15claude', undefined)).toBe('claude')
    expect(startupCommandForDaemon('\x15claude', null)).toBe('claude')
    expect(startupCommandForDaemon('\x15claude', 'garbage')).toBe('claude')
  })

  it('keeps one Ctrl-U for a daemon that keeps it outside the script', () => {
    expect(startupCommandForDaemon('\x15claude', '2.6.120501')).toBe('\x15claude')
    expect(startupCommandForDaemon('\x15\x15\x15claude', '2.6.120605')).toBe('\x15claude')
    expect(startupCommandForDaemon('\x15claude', '2.7.10101')).toBe('\x15claude')
  })

  it('leaves other commands alone', () => {
    expect(startupCommandForDaemon(undefined, '2.6.111602')).toBeUndefined()
    expect(startupCommandForDaemon('claude', '2.6.111602')).toBe('claude')
    expect(startupCommandForDaemon('', '2.6.111602')).toBe('')
  })
})
