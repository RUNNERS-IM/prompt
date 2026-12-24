// `prompt session dedupe`: 같은 대화(RESUME ID)를 이어 쓰는 세션이 둘 이상 살아 있으면 하나만 남기고 닫는다.
// Why: 2026-12-24 m3-pro-1 에서 푸딩 세션 19개가 같은 대화로 새 창이 하나씩 더 열려(옛 창도 뒤 작업을 든 채
// 살아 있음) 관리 세션이 나중 것을 하나씩 찾아 `prompt session close` 로 닫았다.
// 남기는 차례: 답을 쓰는 중 · 뒤 작업이 도는 세션 → 탭에 붙어 있는 세션 → 목록에서 먼저 나온 세션.
// 답을 쓰는 중 · 입력칸에 글이 있는 세션은 닫을 차례여도 닫지 않는다.

import type { RuntimeTerminalClose, RuntimeTerminalRead } from '../../shared/runtime-types'
import type { RuntimeTerminalSummary } from '../../shared/runtime-terminal-contracts'
import type { HandlerContext } from '../dispatch'
import { printResult } from '../format'
import type { RuntimeClient } from '../runtime-client'
import { columnHeaders, emptyListText, formatTable, shortId } from '../command-tree/prompt-output'
import { listTerminals } from '../command-tree/prompt-selectors'
import { compactSkipReason } from './prompt-session-compact'
import {
  assertMacHostCommands,
  listTailscaleMacs,
  readRemoteCompact,
  skippedHostLabel
} from './prompt-session-hosts'
import { listLocalSessions, type SessionItem } from './prompt-session-listing'
import { dedupeStaleTabs } from './prompt-session-dedupe-tabs'

/** 화면으로 본 세션 상태. busy = 답을 쓰는 중 · 뒤 작업, draft = 입력칸에 글. */
export type DedupeScreenState = 'busy' | 'draft' | 'idle' | 'unknown'

export type DedupeOutcome = 'kept' | 'closed' | 'would-close' | 'held'

export type DedupeItem = {
  id: string
  name: string
  resumeId: string
  outcome: DedupeOutcome
  /** 닫은(닫을) 세션이 남긴 세션. */
  keptId?: string
  /** held 의 까닭: busy · draft · caller · close-failed. */
  reason?: string
  host?: string
}

export type DedupeResult = {
  items: DedupeItem[]
  hosts?: { host: string; skipped?: string }[]
  dryRun: boolean
}

export type DedupeCandidate = {
  id: string
  name: string
  agent: string
  resumeId: string
  /** 탭에서 떨어진(주인 없는) 터미널. */
  orphaned: boolean
  screen: DedupeScreenState
}

function screenState(screen: RuntimeTerminalRead | null): DedupeScreenState {
  if (!screen || screen.source !== 'screen') {
    return 'unknown'
  }
  const reason = compactSkipReason(screen, null, 0, 0)
  if (reason === 'working' || reason === 'background') {
    return 'busy'
  }
  if (reason === 'draft') {
    return 'draft'
  }
  return reason === 'unreadable' ? 'unknown' : 'idle'
}

function keepRank(candidate: DedupeCandidate): number {
  return (candidate.screen === 'busy' ? 0 : 2) + (candidate.orphaned ? 1 : 0)
}

/**
 * 같은 대화끼리 묶어 남길 것과 닫을 것을 정한다. 목록 차례가 마지막 기준이다.
 * caller(이 명령을 부른 세션)는 늘 남긴다.
 */
export function planDedupe(
  candidates: readonly DedupeCandidate[],
  caller?: string
): { closeIds: string[]; items: DedupeItem[] } {
  const groups = new Map<string, DedupeCandidate[]>()
  for (const candidate of candidates) {
    const key = `${candidate.agent}:${candidate.resumeId}`
    groups.set(key, [...(groups.get(key) ?? []), candidate])
  }
  const items: DedupeItem[] = []
  const closeIds: string[] = []
  for (const group of groups.values()) {
    if (group.length < 2) {
      continue
    }
    const ordered = group
      .map((candidate, index) => ({ candidate, index }))
      .sort((a, b) => {
        const callerFirst = Number(b.candidate.id === caller) - Number(a.candidate.id === caller)
        return callerFirst || keepRank(a.candidate) - keepRank(b.candidate) || a.index - b.index
      })
      .map(({ candidate }) => candidate)
    const [keep, ...rest] = ordered
    items.push({ id: keep.id, name: keep.name, resumeId: keep.resumeId, outcome: 'kept' })
    for (const extra of rest) {
      const base = { id: extra.id, name: extra.name, resumeId: extra.resumeId, keptId: keep.id }
      const holdReason =
        extra.id === caller
          ? 'caller'
          : extra.screen === 'busy'
            ? 'busy'
            : extra.screen === 'draft'
              ? 'draft'
              : null
      if (holdReason) {
        items.push({ ...base, outcome: 'held', reason: holdReason })
      } else {
        closeIds.push(extra.id)
        items.push({ ...base, outcome: 'would-close' })
      }
    }
  }
  return { closeIds, items }
}

async function readScreen(client: RuntimeClient, id: string): Promise<RuntimeTerminalRead | null> {
  try {
    return (
      await client.call<{ terminal: RuntimeTerminalRead }>('terminal.read', {
        terminal: id,
        screen: true
      })
    ).result.terminal
  } catch {
    return null
  }
}

async function readCandidates(
  client: RuntimeClient,
  terminals: readonly RuntimeTerminalSummary[]
): Promise<DedupeCandidate[]> {
  const { items } = await listLocalSessions(client, undefined)
  const orphanedById = new Map(
    terminals.map((terminal) => [terminal.handle, terminal.orphaned === true])
  )
  const live = items.filter(
    (item): item is SessionItem & { resumeId: string } =>
      item.state !== 'exited' && typeof item.resumeId === 'string' && item.resumeId !== ''
  )
  const counts = new Map<string, number>()
  for (const item of live) {
    const key = `${item.agent}:${item.resumeId}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const duplicated = live.filter((item) => (counts.get(`${item.agent}:${item.resumeId}`) ?? 0) > 1)
  const candidates: DedupeCandidate[] = []
  // 겹친 세션만 화면을 읽는다. 차례로 읽어 한꺼번에 몰리지 않게 한다.
  for (const item of duplicated) {
    candidates.push({
      id: item.id,
      name: item.name,
      agent: item.agent,
      resumeId: item.resumeId,
      orphaned: orphanedById.get(item.id) ?? false,
      screen: screenState(await readScreen(client, item.id))
    })
  }
  return candidates
}

export async function dedupeLocal(client: RuntimeClient, dryRun: boolean): Promise<DedupeItem[]> {
  const caller = process.env.ORCA_TERMINAL_HANDLE
  const terminals = (await listTerminals(client)).result.terminals
  const { items } = planDedupe(await readCandidates(client, terminals), caller)
  if (dryRun) {
    return [...items, ...(await dedupeStaleTabs(client, terminals, true))]
  }
  const results: DedupeItem[] = []
  for (const item of items) {
    if (item.outcome !== 'would-close') {
      results.push(item)
      continue
    }
    try {
      // `prompt session close` 와 같은 길: 탭째 닫고 저장될 때까지 기다린다.
      const { close } = (
        await client.call<{ close: RuntimeTerminalClose }>('terminal.closeTab', {
          terminal: item.id
        })
      ).result
      results.push(
        close.ptyStopVerdict === 'live'
          ? { ...item, outcome: 'held', reason: 'close-failed' }
          : { ...item, outcome: 'closed' }
      )
    } catch {
      results.push({ ...item, outcome: 'held', reason: 'close-failed' })
    }
  }
  // 겹친 터미널을 닫은 뒤의 목록으로, 터미널 없이 남은 같은 대화 탭을 닫는다.
  const after = results.some((item) => item.outcome === 'closed')
    ? (await listTerminals(client)).result.terminals
    : terminals
  return [...results, ...(await dedupeStaleTabs(client, after, false))]
}

function outcomeLabel(item: DedupeItem): string {
  if (item.outcome === 'kept') {
    return 'kept'
  }
  const target = item.keptId ? ` (same as ${shortId(item.keptId)})` : ''
  return item.reason ? `${item.outcome}: ${item.reason}${target}` : `${item.outcome}${target}`
}

export function formatDedupe(result: DedupeResult): string {
  const withHost = result.hosts !== undefined
  const rows = withHost
    ? (result.hosts ?? []).flatMap((entry) =>
        entry.skipped !== undefined
          ? [[entry.host, '-', skippedHostLabel(entry.skipped), '-']]
          : result.items
              .filter((item) => item.host === entry.host)
              .map((item) => [entry.host, shortId(item.id), item.name, outcomeLabel(item)])
      )
    : result.items.map((item) => [shortId(item.id), item.name, outcomeLabel(item)])
  if (rows.length === 0) {
    return emptyListText()
  }
  return formatTable(
    columnHeaders(withHost ? ['mac', 'id', 'name', 'action'] : ['id', 'name', 'action']),
    rows
  )
}

function isDedupeItem(value: unknown): value is DedupeItem {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const item = Object.fromEntries(Object.entries(value))
  return (
    typeof item.id === 'string' && typeof item.name === 'string' && typeof item.outcome === 'string'
  )
}

async function dedupeAllHosts(ctx: HandlerContext, dryRun: boolean): Promise<DedupeResult> {
  assertMacHostCommands('--all-hosts')
  const macs = await listTailscaleMacs()
  const args = ['session', 'dedupe', '--json', ...(dryRun ? ['--dry-run'] : [])]
  const lists = await Promise.all(
    macs.map(async (mac): Promise<{ host: string; items: DedupeItem[]; skipped?: string }> => {
      try {
        if (mac.self) {
          return { host: mac.name, items: await dedupeLocal(ctx.client, dryRun) }
        }
        const items = await readRemoteCompact(mac.name, args)
        if (!Array.isArray(items)) {
          return { host: mac.name, items: [], skipped: 'unexpected reply' }
        }
        return { host: mac.name, items: items.filter(isDedupeItem) }
      } catch (error) {
        return {
          host: mac.name,
          items: [],
          skipped: error instanceof Error ? error.message : String(error)
        }
      }
    })
  )
  return {
    items: lists.flatMap((list) => list.items.map((item) => ({ ...item, host: list.host }))),
    hosts: lists.map(({ host, skipped }) => ({
      host,
      ...(skipped !== undefined ? { skipped } : {})
    })),
    dryRun
  }
}

export async function dedupeSessions(ctx: HandlerContext): Promise<void> {
  const dryRun = ctx.flags.get('dry-run') === true
  const result: DedupeResult =
    ctx.flags.get('all-hosts') === true
      ? await dedupeAllHosts(ctx, dryRun)
      : { items: await dedupeLocal(ctx.client, dryRun), dryRun }
  printResult(
    { id: 'session-dedupe', ok: true, result, _meta: { runtimeId: 'session-dedupe' } },
    ctx.json,
    formatDedupe
  )
}
