import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readStartupFailures, recordStartupFailure } from './startup-log'

const current = Date.UTC(2026, 11, 4)
const record = {
  at: current,
  workspace: '프로그램',
  sessionId: '시험 세션',
  paneId: '시험 분할 창',
  tabName: 'token=fixture-value',
  agent: 'codex',
  mode: 'new',
  shell: 'zsh',
  appVersion: '2.6.120401',
  reason: 'command-missing',
  retryCount: 0,
  tail: ['SECRET=example', 'zsh: command not found: codex', '사용자가 입력한 글']
} as const

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'prompt-startup-log-'))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('시작 실패 기록', () => {
  it('셸의 정해진 거절 줄만 남기고 민감한 글을 가린다', () => {
    expect(readStartupFailures(root, 0)).toEqual([])
    const row = recordStartupFailure(root, record)
    expect(row).toMatchObject({
      tabName: '[redacted:labeled-kv]',
      tail: ['zsh: command not found: codex']
    })
    const raw = readFileSync(join(root, 'launch-failures', 'log.jsonl'), 'utf8')
    expect(raw).not.toContain('fixture-value')
    expect(raw).not.toContain('SECRET=')
    expect(raw).not.toContain('사용자가 입력한 글')
  })

  it('30일 넘은 줄만 버리고 새 기록을 차례대로 읽는다', () => {
    recordStartupFailure(root, { ...record, at: current - 31 * 24 * 60 * 60 * 1000 })
    recordStartupFailure(root, record)
    recordStartupFailure(root, { ...record, at: current + 1, retryCount: 1 })
    expect(readStartupFailures(root, 0).map((row) => row.retryCount)).toEqual([0, 1])
    expect(readStartupFailures(root, current + 1)).toHaveLength(1)
  })

  it('기록을 쓸 수 없으면 실패 상태를 돌려준다', () => {
    writeFileSync(join(root, 'launch-failures'), '폴더 자리에 있는 파일')
    expect(recordStartupFailure(root, record)).toBeNull()
  })
})
