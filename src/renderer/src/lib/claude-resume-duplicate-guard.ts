import type { AppState } from '@/store'
import { parseAppSshPtyId } from '../../../shared/ssh-pty-id'
import { parseRemoteRuntimePtyId } from '../../../shared/remote-runtime/remote-runtime-pty-id'
import { recentClaudeProcessPanes } from './claude-running-session-fill'
import { parsePaneKey } from '../../../shared/stable-pane-id'
import { normalizeAgentProviderSession } from '../../../shared/agent-session-resume'

// Why a minute: a just-restarted pane loses its old status and its new Claude reports the
// conversation only after it starts, so for a while the status table alone would not show it.
const RECENT_LAUNCH_MS = 60_000

const recentLaunches = new Map<string, { paneKey: string; at: number }>()

/** Remember that this pane is about to resume the conversation. */
export function noteClaudeResumeLaunch(
  sessionId: string,
  paneKey: string,
  now = Date.now(),
  agent: 'claude' | 'codex' = 'claude'
): void {
  recentLaunches.set(`${agent}:${sessionId}`, { paneKey, at: now })
}

/** Undefined means this process table cannot answer for the pane. */
export function claudeProcessSessionMatch(
  paneKey: string,
  ptyId: string,
  sessionId: string,
  processes = recentClaudeProcessPanes()
): boolean | undefined {
  if (!processes || parseRemoteRuntimePtyId(ptyId) || parseAppSshPtyId(ptyId)) {
    return undefined
  }
  const sessions = processes.get(paneKey)
  return sessions === null ? undefined : (sessions?.has(sessionId) ?? false)
}

/**
 * Whether another live pane already runs (or was just given) this Claude conversation.
 * Why: two `claude --resume <id>` processes on one conversation both write to it; an account
 * switch on 2026-11-24 brought 14 sessions back twice this way. A pane that is itself waiting for
 * its account restart does not count, so the first of two such panes still moves.
 */
export function isClaudeSessionRunningElsewhere(
  state: Pick<
    AppState,
    'agentStatusByPaneKey' | 'terminalLayoutsByTabId' | 'pendingPaneAccountRestarts'
  > &
    Partial<Pick<AppState, 'pendingStartupByTabId' | 'ptyIdsByTabId'>>,
  sessionId: string,
  paneKey: string,
  now = Date.now(),
  agent: 'claude' | 'codex' = 'claude',
  processes = agent === 'claude' ? recentClaudeProcessPanes(now) : null
): boolean {
  const recent = recentLaunches.get(`${agent}:${sessionId}`)
  if (recent && recent.paneKey !== paneKey && now - recent.at < RECENT_LAUNCH_MS) {
    return true
  }
  const ownTab = parsePaneKey(paneKey)?.tabId
  for (const [tabId, startup] of Object.entries(state.pendingStartupByTabId ?? {})) {
    if (
      tabId !== ownTab &&
      startup.launchAgent === agent &&
      normalizeAgentProviderSession(startup.resumeProviderSession)?.id === sessionId
    ) {
      return true
    }
  }
  const paneKeys = new Set([
    ...Object.keys(state.agentStatusByPaneKey),
    ...(processes?.keys() ?? [])
  ])
  for (const otherKey of paneKeys) {
    if (otherKey === paneKey) {
      continue
    }
    const pane = parsePaneKey(otherKey)
    const ptyId = pane
      ? state.terminalLayoutsByTabId[pane.tabId]?.ptyIdsByLeafId?.[pane.leafId]
      : undefined
    // A status row without a bound terminal is a closed pane's leftover.
    if (
      !ptyId ||
      (pane && state.ptyIdsByTabId && !state.ptyIdsByTabId[pane.tabId]?.includes(ptyId)) ||
      state.pendingPaneAccountRestarts[ptyId]
    ) {
      continue
    }
    const entry = state.agentStatusByPaneKey[otherKey]
    const processMatch = entry?.structuredHostOwned
      ? undefined
      : claudeProcessSessionMatch(otherKey, ptyId, sessionId, processes)
    if (
      processMatch ??
      (entry?.agentType === agent &&
        normalizeAgentProviderSession(entry.providerSession)?.id === sessionId)
    ) {
      return true
    }
  }
  return false
}

export function resetClaudeResumeDuplicateGuardForTests(): void {
  recentLaunches.clear()
}
