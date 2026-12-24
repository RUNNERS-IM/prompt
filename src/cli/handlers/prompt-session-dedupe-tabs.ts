// `prompt session dedupe` 의 두 번째 단계: 터미널 없이 남은 탭 중 같은 대화가 다른 탭의 살아 있는 터미널에서
// 돌고 있는 탭을 닫는다.
// Why: 2026-12-24 m3-pro-1 에서 푸딩 탭이 같은 대화로 한 벌 더 생겼고, 겹친 터미널 19개를 닫은 뒤에도 터미널
// 없는 탭 16개가 옆 목록에 셸 아이콘 줄로 남았다. 이 탭을 누르면 같은 대화를 또 열게 된다.
// 닫는 것은 탭뿐이고 프로세스는 없다. 대화 번호가 살아 있는 터미널과 같을 때만 닫고, 못 읽으면 건드리지 않는다.

import type { RuntimeTerminalSummary } from '../../shared/runtime-terminal-contracts'
import {
  PROMPT_TAB_CONVERSATIONS_METHOD,
  type PromptTabConversationRow,
  type PromptTabConversations
} from '../../shared/prompt-tab-conversations'
import type { RuntimeClient } from '../runtime-client'
import type { DedupeItem } from './prompt-session-dedupe'

export type StaleTabPlan = {
  worktreeId: string
  tabId: string
  title: string
  conversationId: string
  liveHandle: string
}

/** 살아 있는 터미널과 저장된 탭을 맞대어, 터미널 없이 같은 대화를 가진 탭을 고른다. */
export function planStaleTabs(
  live: readonly RuntimeTerminalSummary[],
  tabsByWorktree: ReadonlyMap<string, readonly PromptTabConversationRow[]>
): StaleTabPlan[] {
  const connected = live.filter((terminal) => terminal.connected && terminal.ptyId)
  const liveTabs = new Set(connected.map((terminal) => terminal.tabId))
  const livePtys = new Set(connected.map((terminal) => terminal.ptyId))
  const liveByConversation = new Map<string, RuntimeTerminalSummary>()
  for (const terminal of connected) {
    if (terminal.agentSessionId) {
      liveByConversation.set(terminal.agentSessionId, terminal)
    }
  }
  const plans: StaleTabPlan[] = []
  for (const [worktreeId, tabs] of tabsByWorktree) {
    for (const tab of tabs) {
      if (liveTabs.has(tab.tabId) || tab.ptyIds.some((ptyId) => livePtys.has(ptyId))) {
        continue
      }
      const conversationId = tab.conversationIds.find((id) => liveByConversation.has(id))
      const owner = conversationId ? liveByConversation.get(conversationId) : undefined
      if (!conversationId || !owner || owner.tabId === tab.tabId) {
        continue
      }
      plans.push({
        worktreeId,
        tabId: tab.tabId,
        title: tab.title,
        conversationId,
        liveHandle: owner.handle
      })
    }
  }
  return plans
}

async function readTabs(
  client: RuntimeClient,
  worktreeId: string
): Promise<readonly PromptTabConversationRow[]> {
  try {
    return (
      await client.call<PromptTabConversations>(PROMPT_TAB_CONVERSATIONS_METHOD, {
        worktree: worktreeId
      })
    ).result.tabs
  } catch {
    // 이 호출이 없는 옛 판이거나 못 읽으면 탭은 건드리지 않는다.
    return []
  }
}

export async function dedupeStaleTabs(
  client: RuntimeClient,
  live: readonly RuntimeTerminalSummary[],
  dryRun: boolean
): Promise<DedupeItem[]> {
  const worktreeIds = [...new Set(live.filter((t) => t.agentSessionId).map((t) => t.worktreeId))]
  const tabsByWorktree = new Map<string, readonly PromptTabConversationRow[]>()
  for (const worktreeId of worktreeIds) {
    tabsByWorktree.set(worktreeId, await readTabs(client, worktreeId))
  }
  const items: DedupeItem[] = []
  for (const plan of planStaleTabs(live, tabsByWorktree)) {
    const base = {
      id: plan.tabId,
      name: plan.title,
      resumeId: plan.conversationId,
      keptId: plan.liveHandle,
      reason: 'tab without terminal'
    }
    if (dryRun) {
      items.push({ ...base, outcome: 'would-close' })
      continue
    }
    try {
      const { result } = await client.call<{ refused?: boolean }>('session.tabs.close', {
        worktree: `id:${plan.worktreeId}`,
        tabId: plan.tabId,
        reason: 'user'
      })
      items.push(
        result.refused === true
          ? { ...base, outcome: 'held', reason: 'close-failed' }
          : { ...base, outcome: 'closed' }
      )
    } catch {
      items.push({ ...base, outcome: 'held', reason: 'close-failed' })
    }
  }
  return items
}
