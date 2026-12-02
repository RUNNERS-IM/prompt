import { useAppStore } from '@/store'
import { resolveAgentPaneAuthorityKey } from '@/store/slices/agent-pane-authority'
import { normalizeAgentProviderSession } from '../../../shared/agent-session-resume'
import type {
  ClaudeRunningSessionEvidence,
  ClaudeRunningSessionSnapshot
} from '../../../shared/claude-running-session-evidence'

/**
 * Give each live Claude pane without hook evidence the session its running process reports.
 * Why: a pane whose hooks never reached this Prompt (started before it reopened, or on a folder
 * whose hooks point elsewhere) has no transcript path or resume id, so an account switch could
 * not tell its folder and left it behind, and `prompt session list` showed no RESUME ID.
 * Returns how many panes were filled.
 */
export function applyClaudeRunningSessions(
  evidence: readonly ClaudeRunningSessionEvidence[]
): number {
  const byPane = new Map(evidence.map((item) => [resolveAgentPaneAuthorityKey(item.paneKey), item]))
  let filled = 0
  if (byPane.size === 0) {
    return 0
  }
  useAppStore.getState().updateAgentStatusState((current, changedPaneKeys) => {
    let next = current.agentStatusByPaneKey
    for (const [paneKey, item] of byPane) {
      const entry = next[paneKey]
      if (entry?.agentType !== 'claude' || entry.structuredHostOwned) {
        continue
      }
      const recorded = normalizeAgentProviderSession(entry.providerSession)
      if (!item.fromProcess && recorded?.transcriptPath) {
        continue
      }
      const sameSession = recorded?.id === item.sessionId
      const transcriptPath =
        sameSession && recorded.transcriptPath?.startsWith(`${item.configDir}/projects/`)
          ? recorded.transcriptPath
          : item.transcriptPath
      const cwd = item.cwd ?? (sameSession ? recorded.cwd : undefined)
      if (next === current.agentStatusByPaneKey) {
        next = { ...next }
      }
      next[paneKey] = {
        ...entry,
        claudeRunningConfigDir: item.configDir,
        providerSession: {
          key: 'session_id',
          id: item.sessionId,
          ...(cwd ? { cwd } : {}),
          ...(transcriptPath ? { transcriptPath } : {})
        }
      }
      changedPaneKeys.add(paneKey)
      filled += 1
    }
    return next === current.agentStatusByPaneKey ? current : { agentStatusByPaneKey: next }
  })
  return filled
}

const SNAPSHOT_MAX_AGE_MS = 15_000
let latestSnapshot: { at: number; byPane: ReadonlyMap<string, ReadonlySet<string> | null> } | null =
  null
let inFlight: Promise<ClaudeRunningSessionSnapshot | null> | undefined

export function recentClaudeProcessPanes(
  now = Date.now()
): ReadonlyMap<string, ReadonlySet<string> | null> | null {
  return latestSnapshot && now - latestSnapshot.at < SNAPSHOT_MAX_AGE_MS
    ? latestSnapshot.byPane
    : null
}

/** A null probe result cannot establish that a pane is empty. */
export function refreshClaudeProcessPanes(): Promise<ClaudeRunningSessionSnapshot | null> {
  inFlight ??= (async () => {
    const at = Date.now()
    try {
      const snapshot = await window.api?.claudeAccounts?.probeRunningSessions?.()
      if (!snapshot || !Array.isArray(snapshot.sessions)) {
        latestSnapshot = null
        return null
      }
      const byPane = new Map<string, Set<string> | null>()
      for (const item of snapshot.sessions) {
        const key = resolveAgentPaneAuthorityKey(item.paneKey)
        const ids = byPane.get(key) ?? new Set<string>()
        ids.add(item.sessionId)
        byPane.set(key, ids)
      }
      for (const paneKey of snapshot.unresolvedPaneKeys) {
        byPane.set(resolveAgentPaneAuthorityKey(paneKey), null)
      }
      latestSnapshot = { at, byPane }
      return snapshot
    } catch {
      latestSnapshot = null
      return null
    }
  })().finally(() => {
    inFlight = undefined
  })
  return inFlight
}

/** Fill panes without hook evidence and return the process snapshot used by restart. */
export async function fillClaudePaneSessionsFromProcesses(): Promise<number> {
  const snapshot = await refreshClaudeProcessPanes()
  return snapshot ? applyClaudeRunningSessions(snapshot.sessions) : 0
}
