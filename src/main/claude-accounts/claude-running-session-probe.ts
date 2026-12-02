import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { promisify } from 'node:util'
import { encodeClaudeProjectPath } from '../ai-vault/claude-project-dir-encoding'
import type {
  ClaudeRunningSessionEvidence,
  ClaudeRunningSessionSnapshot
} from '../../shared/claude-running-session-evidence'

const execFileAsync = promisify(execFile)
const PS_TIMEOUT_MS = 5000
export const PANE_KEY_PATTERN = /(?:^|\s)ORCA_PANE_KEY=([^\s:]+:[0-9a-fA-F-]{36})(?=\s|$)/

export type ClaudeProcessRow = { pid: number; command: string }

type SessionFile = { pid?: unknown; sessionId?: unknown; cwd?: unknown; updatedAt?: unknown }

/** Running processes of the requested agent, each with its command line and environment. */
export async function readAgentProcessRows(
  agent: 'claude' | 'codex',
  includeEnvironment = true
): Promise<ClaudeProcessRow[]> {
  const { stdout: list } = await execFileAsync('ps', ['-axo', 'pid=,comm='], {
    timeout: PS_TIMEOUT_MS
  })
  const pids = list
    .split('\n')
    .map((line) => line.trim().match(/^(\d+)\s+(.+)$/))
    .filter((match): match is RegExpMatchArray => !!match && match[2].split('/').at(-1) === agent)
    .map((match) => match[1])
  if (pids.length === 0) {
    return []
  }
  const { stdout } = await execFileAsync(
    'ps',
    [...(includeEnvironment ? ['eww'] : ['ww']), '-o', 'pid=,command=', '-p', pids.join(',')],
    {
      timeout: PS_TIMEOUT_MS,
      maxBuffer: 16 * 1024 * 1024
    }
  )
  return stdout
    .split('\n')
    .map((line) => line.match(/^\s*(\d+)\s+(.*)$/))
    .filter((match): match is RegExpMatchArray => !!match)
    .map((match) => ({ pid: Number(match[1]), command: match[2] }))
}

async function readSessionFile(configDir: string, pid: number): Promise<SessionFile | null> {
  try {
    const parsed = JSON.parse(await readFile(join(configDir, 'sessions', `${pid}.json`), 'utf8'))
    return parsed && typeof parsed === 'object' && parsed.pid === pid ? parsed : null
  } catch {
    return null
  }
}

// ps preserves spaces inside values but flattens argument boundaries. Only consume these
// named absolute paths and a UUID argument before the environment starts.
function processPath(command: string, key: 'CLAUDE_CONFIG_DIR' | 'PWD'): string | undefined {
  const match = command.match(new RegExp(`(?:^|\\s)${key}=(.+?)(?=\\s+[A-Za-z_][A-Za-z_0-9]*=|$)`))
  const path = match?.[1]
  return path && isAbsolute(path) ? path : undefined
}

function processResumeId(command: string): string | undefined {
  const args = command.split(/\s+[A-Za-z_][A-Za-z_0-9]*=/, 1)[0]
  return args.match(
    /(?:^|\s)(?:--resume(?:\s+|=)|-r\s+)([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?=\s|$)/i
  )?.[1]
}

/** Which Prompt pane each running Claude belongs to and which config folder and session it runs. */
export async function probeClaudeRunningSessions(
  configDirs: readonly string[],
  readRows: () => Promise<ClaudeProcessRow[]> = () => readAgentProcessRows('claude')
): Promise<ClaudeRunningSessionSnapshot | null> {
  if (process.platform === 'win32') {
    return null
  }
  let rows: ClaudeProcessRow[]
  try {
    rows = await readRows()
  } catch {
    return null
  }
  const dirs = [...new Set(configDirs.filter(Boolean))]
  const sessions: ClaudeRunningSessionEvidence[] = []
  const unresolvedPaneKeys = new Set<string>()
  for (const row of rows) {
    const paneKey = row.command.match(PANE_KEY_PATTERN)?.[1]
    if (!paneKey) {
      continue
    }
    const liveConfig = processPath(row.command, 'CLAUDE_CONFIG_DIR')
    const liveSession = processResumeId(row.command)
    let best: { configDir: string; file: SessionFile } | null = null
    for (const configDir of liveConfig ? [liveConfig] : dirs) {
      const file = await readSessionFile(configDir, row.pid)
      // Why newest: a folder can keep a stale file from an earlier process that had the same pid.
      if (file && (!best || Number(file.updatedAt ?? 0) > Number(best.file.updatedAt ?? 0))) {
        best = { configDir, file }
      }
    }
    const sessionId = liveSession ?? best?.file.sessionId
    const cwd = typeof best?.file.cwd === 'string' ? best.file.cwd : processPath(row.command, 'PWD')
    const configDir = liveConfig ?? best?.configDir
    if (!configDir || typeof sessionId !== 'string' || !sessionId) {
      unresolvedPaneKeys.add(paneKey)
      continue
    }
    sessions.push({
      paneKey,
      pid: row.pid,
      configDir,
      sessionId,
      ...(cwd
        ? {
            cwd,
            transcriptPath: join(
              configDir,
              'projects',
              encodeClaudeProjectPath(cwd),
              `${sessionId}.jsonl`
            )
          }
        : {}),
      ...(liveConfig && liveSession ? { fromProcess: true } : {})
    })
  }
  return { sessions, unresolvedPaneKeys: [...unresolvedPaneKeys] }
}
