import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { appendClaudeAccountSwitchLog } from './claude-account-switch-log'

const roots: string[] = []
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })))

describe('appendClaudeAccountSwitchLog', () => {
  it('사건마다 시각을 붙여 한 줄씩 쓴다', () => {
    const root = mkdtempSync(join(tmpdir(), 'switch-log-'))
    roots.push(root)
    const path = join(root, 'logs', 'claude-account-switch.jsonl')
    appendClaudeAccountSwitchLog(
      { event: 'auto-skip', why: 'all-full' },
      path,
      new Date('2026-12-10T05:00:00Z')
    )
    appendClaudeAccountSwitchLog(
      { event: 'switch', reason: 'manual', fromAccountId: 'a', toAccountId: 'b' },
      path,
      new Date('2026-12-10T05:01:00Z')
    )
    const lines = readFileSync(path, 'utf-8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    expect(lines).toEqual([
      { at: '2026-12-10T05:00:00.000Z', event: 'auto-skip', why: 'all-full' },
      {
        at: '2026-12-10T05:01:00.000Z',
        event: 'switch',
        reason: 'manual',
        fromAccountId: 'a',
        toAccountId: 'b'
      }
    ])
  })

  it('2MB 를 넘으면 .1 로 옮기고 새로 쓴다', () => {
    const root = mkdtempSync(join(tmpdir(), 'switch-log-'))
    roots.push(root)
    const path = join(root, 'claude-account-switch.jsonl')
    writeFileSync(path, 'x'.repeat(2 * 1024 * 1024 + 1))
    appendClaudeAccountSwitchLog({ event: 'auto-skip', why: 'busy' }, path)
    expect(existsSync(`${path}.1`)).toBe(true)
    expect(readFileSync(path, 'utf-8').split('\n').filter(Boolean)).toHaveLength(1)
  })
})
