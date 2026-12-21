import { useAppStore } from '@/store'
import type { AgentStatusEntry } from '../../../shared/agent-status-types'
import type { SleepingAgentSessionRecord } from '../../../shared/agent-session-resume'
import type { TerminalTab } from '../../../shared/terminal-tab-types'
import type { RetainedAgentEntry } from '@/store/slices/agent-status/agent-status-contract'
import { parseAgentStatusPaneIdentity } from '../../../shared/agent-status-worktree-attribution'
import type { RuntimeTerminalListResult } from '../../../shared/runtime-types'
import { PROMPT_BLOCK_UPSTREAM_SERVICES } from '../../../shared/prompt-upstream'
import { isPromptExtraWindow } from './prompt-windows'
import { recordRendererCrashBreadcrumb } from './crash-breadcrumb-recorder'

/**
 * 같은 대화를 이어 쓰는 탭이 이미 살아 있는데, 터미널이 꺼진 옛 탭 · 남겨 둔 줄이 같은 대화를
 * 들고 남아 있으면 옛 것을 치운다.
 *
 * 2026-12-20 m3-pro-1: 맥을 다시 켠 뒤 `prompt session resume` 으로 같은 대화 20개를 새 탭에
 * 다시 열자, 다시 켜기 전 탭(끝남 · 3일)과 새 탭(5분)이 왼쪽 목록에 두 벌로 남았다. 옛 탭은
 * 터미널이 없어 `prompt session list` 에 안 나와 명령으로 닫을 수도 없었고, 옛 탭을 누르면 같은
 * 대화를 한 번 더 이어 열어 두 창이 한 대화에 쓰게 된다. 터미널이 살아 있는 탭은 건드리지 않는다.
 */
export type StaleDuplicateSessions = {
  tabIds: string[]
  retainedPaneKeys: string[]
}

/** Prompt 본체가 지금 붙잡고 있는 터미널(`prompt session list` 와 같은 출처). */
export type LiveTerminal = {
  tabId: string
  agentSessionId?: string
  ptyId?: string | null
  /** 탭이 잠깐 화면에서 빠진(주인 없는) 터미널이 마지막으로 있던 칸. */
  recordedPaneKey?: string
}

type StaleDuplicateInput = {
  tabsByWorktree: Record<string, TerminalTab[] | undefined>
  /** 탭마다 묶인 터미널 id. 목록의 탭 id 가 달라도 이 터미널이 살아 있으면 그 탭은 살아 있다. */
  ptyIdsByTabId?: Record<string, readonly string[] | undefined>
  liveTerminals: readonly LiveTerminal[]
  agentStatusByPaneKey: Record<string, AgentStatusEntry>
  retainedAgentsByPaneKey: Record<string, RetainedAgentEntry>
  /** 앱을 끌 때 저장해 둔 탭별 대화 기록. 다시 켠 뒤 아직 안 이어진 옛 탭은 이것으로만 대화를 안다. */
  sleepingAgentSessionsByPaneKey?: Record<string, SleepingAgentSessionRecord>
}

// 대화 번호(Claude · Codex 의 UUID)만으로 묶는다. 상태 줄은 에이전트 이름이 빠져 올 때가 있다.
function conversationKey(entry: AgentStatusEntry): string | null {
  return entry.providerSession?.id?.trim() || null
}

export function findStaleDuplicateSessions(state: StaleDuplicateInput): StaleDuplicateSessions {
  // 대화 → 그 대화를 지금 이어 쓰는(터미널이 살아 있는) 탭들
  const liveTabsByConversation = new Map<string, Set<string>>()
  // 터미널이 꺼진 탭 → 그 탭이 들고 있는 대화들
  const conversationsByDeadTab = new Map<string, Set<string>>()
  // 살아 있는 탭: 목록의 탭 id, 주인 없는 터미널이 마지막으로 있던 칸의 탭, 살아 있는 터미널 id 가 묶인 탭.
  const liveTabIds = new Set(state.liveTerminals.map((terminal) => terminal.tabId))
  const livePtyIds = new Set(state.liveTerminals.flatMap((terminal) => terminal.ptyId ?? []))
  for (const terminal of state.liveTerminals) {
    const recordedTabId = terminal.recordedPaneKey
      ? parseAgentStatusPaneIdentity(terminal.recordedPaneKey)?.tabId
      : undefined
    if (recordedTabId) {
      liveTabIds.add(recordedTabId)
    }
  }
  for (const tabs of Object.values(state.tabsByWorktree)) {
    for (const tab of tabs ?? []) {
      const bound = [tab.ptyId, ...(state.ptyIdsByTabId?.[tab.id] ?? [])]
      if (bound.some((ptyId) => ptyId && livePtyIds.has(ptyId))) {
        liveTabIds.add(tab.id)
      }
    }
  }
  const markLive = (tabId: string, key: string): void => {
    const live = liveTabsByConversation.get(key) ?? new Set<string>()
    live.add(tabId)
    liveTabsByConversation.set(key, live)
  }
  for (const terminal of state.liveTerminals) {
    const id = terminal.agentSessionId?.trim()
    if (id) {
      markLive(terminal.tabId, id)
    }
  }
  const note = (tabId: string, key: string): void => {
    if (liveTabIds.has(tabId)) {
      markLive(tabId, key)
    } else {
      const held = conversationsByDeadTab.get(tabId) ?? new Set<string>()
      held.add(key)
      conversationsByDeadTab.set(tabId, held)
    }
  }

  const existingTabIds = new Set<string>()
  for (const tabs of Object.values(state.tabsByWorktree)) {
    for (const tab of tabs ?? []) {
      // 여는 중 · 되살리는 중인 탭은 아직 터미널이 안 붙었을 뿐이라 세지 않는다.
      if (
        tab.pendingActivationSpawn ||
        tab.recovery ||
        (tab.agentLaunchPane && !tab.agentLaunchPane.outcome)
      ) {
        continue
      }
      existingTabIds.add(tab.id)
      // 탭에 묶인 대화 이름(저장되어 다시 켠 뒤에도 남음)도 그 탭의 대화로 센다.
      const titled = tab.aiVaultTitle
      if (titled?.sessionId?.trim()) {
        note(tab.id, titled.sessionId.trim())
      }
    }
  }

  for (const record of Object.values(state.sleepingAgentSessionsByPaneKey ?? {})) {
    const key = record.providerSession?.id?.trim()
    const tabId = record.tabId ?? parseAgentStatusPaneIdentity(record.paneKey)?.tabId
    if (key && tabId && existingTabIds.has(tabId)) {
      note(tabId, key)
    }
  }

  for (const entry of Object.values(state.agentStatusByPaneKey)) {
    const key = conversationKey(entry)
    const tabId = parseAgentStatusPaneIdentity(entry.paneKey)?.tabId
    if (!key || !tabId || !existingTabIds.has(tabId)) {
      continue
    }
    note(tabId, key)
  }

  const tabIds: string[] = []
  for (const [tabId, conversations] of conversationsByDeadTab) {
    // 꺼진 탭이 든 대화가 모두 다른 살아 있는 탭에서 이어지고 있을 때만 닫는다.
    const allCarriedElsewhere = [...conversations].every((key) =>
      [...(liveTabsByConversation.get(key) ?? [])].some((liveTabId) => liveTabId !== tabId)
    )
    if (allCarriedElsewhere) {
      tabIds.push(tabId)
    }
  }

  const retainedPaneKeys: string[] = []
  for (const [paneKey, retained] of Object.entries(state.retainedAgentsByPaneKey)) {
    const key = conversationKey(retained.entry)
    const live = key ? liveTabsByConversation.get(key) : undefined
    if (live && [...live].some((liveTabId) => liveTabId !== retained.tab.id)) {
      retainedPaneKeys.push(paneKey)
    }
  }

  return { tabIds, retainedPaneKeys }
}

const CHECK_DELAY_MS = 2_000
/**
 * 꺼졌다는 판정이 이만큼 이어진 탭만 닫는다. 쉬게 둔(park) 터미널은 잠깐 목록에서 꺼진 것처럼 보일 수 있다.
 * Why: 2026-12-21 m1-max-1 에서 쉬게 두기 판정이 뒤집힌 직후, 대화 기록이 큰(1.2GB) 살아 있는 사주맵 탭이
 * 한꺼번에 닫혔다(daemon.log operator_close · 앱 창). 한 번 본 판정만으로 닫지 않는다.
 */
const DEAD_FOR_MS = 120_000
const RECHECK_MS = 30_000

/** 본체의 터미널 목록. 다 못 셌거나(잘림 · 오류) 못 물으면 null — 그때는 아무것도 닫지 않는다. */
async function readLiveTerminals(): Promise<LiveTerminal[] | null> {
  if (typeof window === 'undefined' || !window.api?.runtime?.call) {
    return null
  }
  const response = await window.api.runtime.call({
    method: 'terminal.list',
    params: { limit: 10_000, requireFreshPtyLiveness: true, includeVisualLayouts: false }
  })
  if (!response.ok) {
    return null
  }
  const result = response.result as RuntimeTerminalListResult
  if (!Array.isArray(result?.terminals) || result.truncated === true) {
    return null
  }
  return result.terminals
    .filter((terminal) => terminal.connected !== false)
    .map((terminal) => ({
      tabId: terminal.tabId,
      agentSessionId: terminal.agentSessionId,
      ptyId: terminal.ptyId,
      recordedPaneKey: terminal.recordedPaneKey
    }))
}

/**
 * 앱이 떠 있는 동안 상태가 바뀔 때마다(2초 모아서) 같은 대화가 다른 탭에서 살아 있는 남긴 줄을 치운다. Prompt 판에서만.
 * 꺼진 것으로 보이는 탭은 닫지 않고 기록(prompt_stale_duplicate_tab_seen)만 남긴다. 터미널이 살아 있는 탭을
 * 꺼진 것으로 잘못 보아 닫은 일이 세 번 있었다(2026-12-21 m1-max-1).
 */
export function installPromptStaleDuplicateSessionCleanup(): () => void {
  // 탭을 닫는 일은 주 창 한 곳만 한다(창마다 돌면 같은 탭을 여러 번 닫으려 든다).
  if (!PROMPT_BLOCK_UPSTREAM_SERVICES || isPromptExtraWindow) {
    return () => {}
  }
  let timer: ReturnType<typeof setTimeout> | null = null
  let running = false
  // 탭 → 처음 꺼진 것으로 본 시각. 다음 판정에서 살아 있으면 지운다.
  const deadSince = new Map<string, number>()
  const reported = new Set<string>()
  const run = async (): Promise<void> => {
    timer = null
    if (running) {
      return
    }
    running = true
    try {
      const liveTerminals = await readLiveTerminals()
      if (!liveTerminals) {
        return
      }
      const state = useAppStore.getState()
      const { tabIds, retainedPaneKeys } = findStaleDuplicateSessions({
        tabsByWorktree: state.tabsByWorktree ?? {},
        ptyIdsByTabId: state.ptyIdsByTabId ?? {},
        liveTerminals,
        agentStatusByPaneKey: state.agentStatusByPaneKey ?? {},
        retainedAgentsByPaneKey: state.retainedAgentsByPaneKey ?? {},
        sleepingAgentSessionsByPaneKey: state.sleepingAgentSessionsByPaneKey ?? {}
      })
      if (retainedPaneKeys.length > 0) {
        state.dismissRetainedAgents(retainedPaneKeys)
      }
      const now = Date.now()
      for (const tabId of deadSince.keys()) {
        if (!tabIds.includes(tabId)) {
          deadSince.delete(tabId)
        }
      }
      for (const tabId of tabIds) {
        const since = deadSince.get(tabId) ?? now
        deadSince.set(tabId, since)
        if (now - since < DEAD_FOR_MS) {
          continue
        }
        // 닫지 않고 기록만 한다(탭마다 한 번). 2026-12-21 m1-max-1 에서 resume 한 살아 있는 탭이 뜬 지 10초 만에
        // 하나씩, 또 쉬게 두기 판정이 뒤집힌 뒤 여러 개가 한꺼번에 닫혀, 자동으로 탭을 닫는 일은 끔.
        if (!reported.has(tabId)) {
          reported.add(tabId)
          recordRendererCrashBreadcrumb('prompt_stale_duplicate_tab_seen', {
            tabId,
            deadForMs: now - since
          })
        }
      }
    } catch (error) {
      console.warn('[prompt] stale duplicate session check failed', error)
    } finally {
      running = false
    }
  }
  const unsubscribe = useAppStore.subscribe((state, previous) => {
    if (
      state.agentStatusByPaneKey === previous.agentStatusByPaneKey &&
      state.tabsByWorktree === previous.tabsByWorktree &&
      state.retainedAgentsByPaneKey === previous.retainedAgentsByPaneKey &&
      state.sleepingAgentSessionsByPaneKey === previous.sleepingAgentSessionsByPaneKey
    ) {
      return
    }
    if (timer === null) {
      timer = setTimeout(() => void run(), CHECK_DELAY_MS)
    }
  })
  timer = setTimeout(() => void run(), CHECK_DELAY_MS)
  // 상태가 안 바뀌어도 꺼진 판정이 이어지는지 다시 본다(닫기 전 기다리는 시간이 차도록).
  const recheck = setInterval(() => {
    if (deadSince.size > 0 && timer === null) {
      timer = setTimeout(() => void run(), 0)
    }
  }, RECHECK_MS)
  return () => {
    unsubscribe()
    clearInterval(recheck)
    if (timer !== null) {
      clearTimeout(timer)
    }
  }
}
