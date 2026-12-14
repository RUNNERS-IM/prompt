import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { getLogsDirectory } from './logs-directory'
import type { ClaudeAccountSwitchLogEntry } from '../../shared/claude-account-switch-log-types'

// 한 줄에 사건 하나(JSON). 맥마다 이 파일을 모아 계정이 왜 · 언제 바뀌었는지 본다(2026-12-10 사용자:
// 「로그들을 남기게 하고 로그들을 우리가 수집하는 방식」). 2MB 를 넘으면 .1 로 한 벌만 남긴다.
const MAX_BYTES = 2 * 1024 * 1024

export function claudeAccountSwitchLogPath(): string {
  return join(getLogsDirectory(), 'claude-account-switch.jsonl')
}

export function appendClaudeAccountSwitchLog(
  entry: ClaudeAccountSwitchLogEntry,
  path?: string,
  now: Date = new Date()
): void {
  try {
    path ??= claudeAccountSwitchLogPath()
    mkdirSync(dirname(path), { recursive: true })
    try {
      if (statSync(path).size > MAX_BYTES) {
        renameSync(path, `${path}.1`)
      }
    } catch {
      // 아직 파일이 없음.
    }
    appendFileSync(path, `${JSON.stringify({ at: now.toISOString(), ...entry })}\n`, 'utf-8')
  } catch (error) {
    // 기록이 실패해도 계정 바꾸기는 막지 않는다.
    console.warn('[claude-account-switch-log] write failed:', error)
  }
}
