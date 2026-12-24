import { homedir } from 'node:os'
import { join } from 'node:path'
import { getAppEnvironment } from '../../shared/app-environment'
import type { ClaudeRunningSessionEvidence } from '../../shared/claude-running-session-evidence'
import { listClaudeProfileHomesAsync } from './claude-profile-homes'
import { probeClaudeRunningSessions } from './claude-running-session-probe'

// Why: listings come often, so a probe this recent is reused instead of running ps again.
const REFRESH_EVERY_MS = 15_000

let byPaneKey = new Map<string, string>()
let refreshedAt = 0
let inFlight: Promise<void> | null = null

/** Remember which conversation each pane's running Claude is on. */
export function rememberClaudeRunningSessions(
  evidence: readonly ClaudeRunningSessionEvidence[],
  now = Date.now()
): void {
  byPaneKey = new Map(evidence.map((item) => [item.paneKey, item.sessionId]))
  refreshedAt = now
}

/** The conversation id the pane's running Claude reported, when a recent probe saw one. */
export function runningClaudeSessionIdForPane(paneKey: string): string | undefined {
  return byPaneKey.get(paneKey)
}

async function defaultConfigDirs(): Promise<string[]> {
  const profileHomes = await listClaudeProfileHomesAsync(getAppEnvironment().getPath('userData'))
  return [join(homedir(), '.claude'), ...profileHomes]
}

/**
 * Probe the running Claude processes unless a recent probe is still fresh.
 * Why: a pane whose hooks never reached this Prompt has no hook conversation id, so
 * `prompt session list` showed no RESUME ID for it.
 */
export function refreshClaudeRunningSessions(
  configDirs: () => Promise<string[]> = defaultConfigDirs
): Promise<void> {
  if (Date.now() - refreshedAt < REFRESH_EVERY_MS) {
    return Promise.resolve()
  }
  inFlight ??= (async () => {
    try {
      const snapshot = await probeClaudeRunningSessions(await configDirs())
      rememberClaudeRunningSessions(snapshot?.sessions ?? [])
    } catch {
      // Why quiet: the listing still works with hook ids alone.
    } finally {
      inFlight = null
    }
  })()
  return inFlight
}

// Why short: a restore wave opens many panes within a second; one ps answers them all.
const CONVERSATION_PROBE_REUSE_MS = 2_000
let conversationProbe: {
  at: number
  sessions: Promise<readonly ClaudeRunningSessionEvidence[] | null>
} | null = null

/**
 * Whether a Claude process on this Mac already runs this conversation, read from ps and the
 * session files, not from tabs: a terminal its tab lost still counts. null when ps could not be read.
 * Why: 2026-12-24 m3-pro-1 restored 19 tabs into new Claude processes while the old ones, cut off
 * from their tabs, kept running the same conversations with their background work.
 */
export async function isClaudeConversationRunning(
  sessionId: string,
  configDirs: () => Promise<string[]> = defaultConfigDirs,
  now = Date.now()
): Promise<boolean | null> {
  const id = sessionId.trim()
  if (!id) {
    return false
  }
  if (!conversationProbe || now - conversationProbe.at >= CONVERSATION_PROBE_REUSE_MS) {
    conversationProbe = {
      at: now,
      sessions: (async () => {
        try {
          const snapshot = await probeClaudeRunningSessions(await configDirs())
          if (snapshot) {
            rememberClaudeRunningSessions(snapshot.sessions, now)
          }
          return snapshot?.sessions ?? null
        } catch {
          return null
        }
      })()
    }
  }
  const sessions = await conversationProbe.sessions
  return sessions ? sessions.some((session) => session.sessionId === id) : null
}

export function resetClaudeRunningSessionCacheForTests(): void {
  byPaneKey = new Map()
  refreshedAt = 0
  inFlight = null
  conversationProbe = null
}
