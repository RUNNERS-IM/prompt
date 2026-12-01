import {
  PANE_KEY_PATTERN,
  readAgentProcessRows
} from '../claude-accounts/claude-running-session-probe'
import { splitCommandLineArgv } from '../opencode/opencode-client-sweep'
import { CODEX_CLI_CONVERSATIONS } from './codex-cli-conversations'

const REFRESH_MS = 15_000
const CODEX_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
let sessions = new Map<string, string>()
let lastRefresh = 0
let pending: Promise<void> | null = null

export function readCodexResumeId(command: string): string | undefined {
  const argv = splitCommandLineArgv(command)
  const marker = argv.indexOf('--')
  const options = argv.slice(1, marker === -1 ? undefined : marker)
  const target = CODEX_CLI_CONVERSATIONS.sessionHistory?.parseResumeArgs?.(options)?.target
  return target && CODEX_ID.test(target) ? target : undefined
}

export function runningCodexSessionIdForPane(paneKey: string): string | undefined {
  return sessions.get(paneKey)
}

export function refreshCodexRunningSessions(): Promise<void> {
  if (process.platform !== 'darwin' || Date.now() - lastRefresh < REFRESH_MS) {
    return Promise.resolve()
  }
  pending ??= (async () => {
    try {
      const rows = await readAgentProcessRows('codex')
      const args = rows.length ? await readAgentProcessRows('codex', false) : []
      const byPid = new Map(args.map((row) => [row.pid, row.command]))
      const updated = new Map<string, string>()
      for (const row of rows) {
        const pane = row.command.match(PANE_KEY_PATTERN)?.[1]
        const command = byPid.get(row.pid)
        const id = command && readCodexResumeId(command)
        if (pane && id) {
          updated.set(pane, id)
        }
      }
      sessions = updated
    } catch {
      sessions.clear()
    } finally {
      lastRefresh = Date.now()
      pending = null
    }
  })()
  return pending
}
