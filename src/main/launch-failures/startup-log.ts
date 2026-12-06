import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { redactString } from '../observability/redactor'
import type { StartupFailureReason } from './startup-verdict'

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export type StartupFailureRecord = {
  id: string
  at: number
  workspace: string
  sessionId: string
  paneId: string
  tabName: string
  agent: 'claude' | 'codex'
  mode: 'new' | 'resume' | 'account-restart' | 'quota-resume'
  shell: string
  appVersion: string
  reason: StartupFailureReason
  retryCount: number
  tail: readonly string[]
}

function logPath(userData: string): string {
  return join(userData, 'launch-failures', 'log.jsonl')
}

function safeLabel(value: string): string {
  // 가리기 전에 자르면 토큰 끝이 사라져 기존 진단 기록의 규칙을 피할 수 있다.
  return redactString(value)
    .replace(/[\r\n\t]/g, ' ')
    .slice(0, 256)
}

function safeTail(tail: readonly string[]): string[] {
  // 셸 출력에는 명령, 환경 변수, 손님이 붙여 넣은 글도 섞인다.
  // 인수 없이 알려진 에이전트 이름만 담긴 셸의 거절 줄만 기록한다.
  return tail
    .slice(-6)
    .map(redactString)
    .filter((line) =>
      /^(?:zsh: command not found:|bash:|fish: unknown command:)\s+(?:claude|codex)(?:: command not found)?$/i.test(
        line.trim()
      )
    )
}

export function readStartupFailures(
  userData: string,
  since: number = Date.now() - RETENTION_MS
): StartupFailureRecord[] {
  let log: string
  try {
    log = readFileSync(logPath(userData), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return []
    }
    throw error
  }

  return log.split('\n').flatMap((line) => {
    if (!line.trim()) {
      return []
    }
    try {
      const value: StartupFailureRecord = JSON.parse(line)
      return Number.isFinite(value?.at) && value.at >= since ? [value] : []
    } catch {
      return []
    }
  })
}

/** 기록하는 곳은 주 프로세스 하나다. 한 번에 파일을 바꿔 명령에서 쓰는 중인 글을 읽지 않게 한다. */
export function recordStartupFailure(
  userData: string,
  record: Omit<StartupFailureRecord, 'id'>
): StartupFailureRecord | null {
  const file = logPath(userData)
  const next = `${file}.${randomUUID()}.tmp`
  const row: StartupFailureRecord = {
    id: randomUUID(),
    at: record.at,
    workspace: safeLabel(record.workspace),
    sessionId: safeLabel(record.sessionId),
    paneId: safeLabel(record.paneId),
    tabName: safeLabel(record.tabName),
    agent: record.agent,
    mode: record.mode,
    shell: safeLabel(record.shell),
    appVersion: safeLabel(record.appVersion),
    reason: record.reason,
    retryCount: record.retryCount,
    tail: safeTail(record.tail)
  }
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const rows = [...readStartupFailures(userData, row.at - RETENTION_MS), row]
    writeFileSync(next, rows.map((value) => JSON.stringify(value)).join('\n') + '\n', {
      encoding: 'utf8',
      mode: 0o600
    })
    renameSync(next, file)
    return row
  } catch {
    return null
  } finally {
    try {
      rmSync(next, { force: true })
    } catch {
      // 기록 정리 실패가 세션 시작을 막지 않는다.
    }
  }
}
