import { mkdtempSync, rmSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RESUME_LOCK_HOLD_MS, acquireResumeLock } from './prompt-session-resume-lock'

let directory: string
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'resume-lock-test-'))
})
afterEach(() => {
  rmSync(directory, { recursive: true, force: true })
})

describe('acquireResumeLock', () => {
  it('lets only the first of two resumes of one conversation through', () => {
    expect(acquireResumeLock('local:abc', Date.now(), directory)).toBe(true)
    expect(acquireResumeLock('local:abc', Date.now(), directory)).toBe(false)
    expect(acquireResumeLock('local:other', Date.now(), directory)).toBe(true)
  })

  it('takes a lock again once it is stale', () => {
    expect(acquireResumeLock('local:abc', Date.now(), directory)).toBe(true)
    const old = (Date.now() - RESUME_LOCK_HOLD_MS - 1000) / 1000
    utimesSync(join(directory, 'local:abc'), old, old)
    expect(acquireResumeLock('local:abc', Date.now(), directory)).toBe(true)
  })
})
