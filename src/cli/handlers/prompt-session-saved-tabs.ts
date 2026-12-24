// 저장된 탭(터미널이 없어 잠든 탭 포함)과 그 탭이 든 대화 번호를 읽는다.
// Why: 2026-12-23 m3-pro-1 이 다시 켜진 뒤 푸딩 탭 21개는 잠든 탭으로 남았는데 `prompt session list` 는 터미널이
// 있는 세션만 보여 줘, 관리 세션이 세션이 사라진 줄 알고 `prompt session resume` 을 20번 돌려 탭이 두 벌이 됐다.
// resume 은 같은 대화를 든 잠든 탭을 깨우고, list 는 잠든 탭도 알린다.

import type { RuntimeTerminalSummary } from '../../shared/runtime-terminal-contracts'
import {
  PROMPT_TAB_CONVERSATIONS_METHOD,
  type PromptTabConversationRow,
  type PromptTabConversations
} from '../../shared/prompt-tab-conversations'
import type { RuntimeClient } from '../runtime-client'
import type { HandlerContext } from '../dispatch'
import { printResult } from '../format'
import type { RuntimeRpcSuccess } from '../../shared/runtime-rpc-envelope'
import type { RuntimeTerminalListResult } from '../../shared/runtime-types'

export type SavedTab = PromptTabConversationRow & { worktreeId: string }

/** 모든 작업 공간의 저장된 탭. 이 호출이 없는 옛 판이거나 못 읽으면 빈 목록이다. */
export async function readSavedTabs(client: RuntimeClient): Promise<SavedTab[]> {
  let worktreeIds: string[]
  try {
    const { result } = await client.call<{ snapshots: { worktree: string }[] }>(
      'session.tabs.listAll',
      null
    )
    worktreeIds = [...new Set(result.snapshots.map((snapshot) => snapshot.worktree))]
  } catch {
    return []
  }
  const tabs: SavedTab[] = []
  for (const worktreeId of worktreeIds) {
    try {
      const { result } = await client.call<PromptTabConversations>(
        PROMPT_TAB_CONVERSATIONS_METHOD,
        { worktree: worktreeId }
      )
      tabs.push(...result.tabs.map((tab) => ({ ...tab, worktreeId })))
    } catch {
      return []
    }
  }
  return tabs
}

/** 살아 있는 터미널이 붙지 않은 탭. */
export function sleepingTabs(
  tabs: readonly SavedTab[],
  live: readonly RuntimeTerminalSummary[]
): SavedTab[] {
  const connected = live.filter((terminal) => terminal.connected && terminal.ptyId)
  const liveTabs = new Set(connected.map((terminal) => terminal.tabId))
  const livePtys = new Set(connected.map((terminal) => terminal.ptyId))
  return tabs.filter(
    (tab) =>
      tab.conversationIds.length > 0 &&
      !liveTabs.has(tab.tabId) &&
      !tab.ptyIds.some((ptyId) => livePtys.has(ptyId))
  )
}

/** 잠든 탭 줄: 이름과 대화 번호. 같은 대화가 다른 터미널에서 돌고 있으면 뺀다(그건 dedupe 가 닫을 탭). */
export function sleepingSessionLines(
  tabs: readonly SavedTab[],
  live: readonly RuntimeTerminalSummary[]
): { name: string; resumeId: string; tabId: string }[] {
  const running = new Set(live.flatMap((terminal) => terminal.agentSessionId ?? []))
  return sleepingTabs(tabs, live).flatMap((tab) => {
    const resumeId = tab.conversationIds[0]
    return tab.conversationIds.some((id) => running.has(id))
      ? []
      : [{ name: tab.title, resumeId, tabId: tab.tabId }]
  })
}

/**
 * resume 앞에서: 이 대화를 든 잠든 탭이 있으면 새 탭 대신 그 탭을 깨운다.
 * 깨운 탭을 돌려주고, 그런 탭이 없으면 null.
 */
export async function wakeSleepingTabFor(
  client: RuntimeClient,
  live: readonly RuntimeTerminalSummary[],
  resumeId: string
): Promise<SavedTab | null> {
  const tab = sleepingTabs(await readSavedTabs(client), live).find((candidate) =>
    candidate.conversationIds.includes(resumeId)
  )
  if (!tab) {
    return null
  }
  await client.call('session.tabs.activate', {
    worktree: `id:${tab.worktreeId}`,
    tabId: tab.tabId,
    navigation: 'host',
    intent: 'user'
  })
  return tab
}

/** `prompt session list` 아래에 붙일 잠든 탭 줄. */
export async function listSleepingTabs(
  client: RuntimeClient,
  response: { result: { terminals: readonly RuntimeTerminalSummary[] } }
): Promise<{ name: string; resumeId: string; tabId: string }[]> {
  return sleepingSessionLines(await readSavedTabs(client), response.result.terminals)
}

export function withSleepingTabs(
  table: string,
  sleeping: readonly { name: string; resumeId: string }[]
): string {
  if (sleeping.length === 0) {
    return table
  }
  const lines = sleeping.map((tab) => `  ${tab.name}  ${tab.resumeId}`)
  return [
    table,
    '',
    `Sleeping tabs (no terminal yet; they wake when opened, or with \`prompt session resume <resume id>\`): ${sleeping.length}`,
    ...lines
  ].join('\n')
}

/** `prompt session list` 의 출력: 터미널 세션 표 아래에 잠든 탭을 붙인다. 프로젝트 · 작업 공간으로 거르면 붙이지 않는다. */
export async function printSessionList<T>(
  ctx: HandlerContext,
  response: RuntimeRpcSuccess<RuntimeTerminalListResult>,
  items: T[],
  filtered: boolean,
  formatItems: (result: { items: T[] }) => string
): Promise<void> {
  const sleeping = filtered ? [] : await listSleepingTabs(ctx.client, response)
  printResult(
    {
      ...response,
      result: {
        items,
        totalCount: items.length,
        truncated: response.result.truncated,
        ...(sleeping.length > 0 ? { sleeping } : {})
      }
    },
    ctx.json,
    (result) => withSleepingTabs(formatItems(result), sleeping)
  )
}

/** resume 앞에서 잠든 탭을 깨웠으면 알리고 true. */
export async function resumeIntoSleepingTab(
  ctx: HandlerContext,
  live: readonly RuntimeTerminalSummary[],
  resumeId: string
): Promise<boolean> {
  const woken = await wakeSleepingTabFor(ctx.client, live, resumeId)
  if (!woken) {
    return false
  }
  printResult(
    { id: 'session-resume', ok: true, result: { woke: woken }, _meta: { runtimeId: 'resume' } },
    ctx.json,
    () => `Woke the existing tab "${woken.title}" that holds this conversation.`
  )
  return true
}
