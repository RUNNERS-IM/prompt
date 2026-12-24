// `prompt terminal prune`: 에이전트 없이 셸만 남아 오래 쉰 터미널을 닫는다.
// Why: 2026-12-24 m3-pro-1 에서 겹쳐 열린 창을 닫고 나니 에이전트 없이 셸만 남은 터미널이 여럿 남았고,
// 사용자가 「이런 중복 터미널 창들은 이런 명령어가 없으면 생성하고」라고 했다.
// 닫는 것: 에이전트 없음 · 맨 앞 프로세스가 셸 · 그 밑에 도는 프로세스 없음 · --idle 시간(기본 6시간) 넘게 출력 없음.
// 하나라도 확인이 안 되면(읽기 실패 · 출력 시각 없음) 닫지 않는다.

import type { RuntimeTerminalClose, RuntimeTerminalSummary } from '../../shared/runtime-types'
import type { TerminalProcessInspection } from '../../shared/terminal-process-inspection'
import { isShellProcess } from '../../shared/shell-process-detection'
import type { HandlerContext } from '../dispatch'
import { getOptionalStringFlag } from '../flags'
import { printResult } from '../format'
import type { RuntimeClient } from '../runtime-client'
import { RuntimeClientError } from '../runtime/types'
import { columnHeaders, emptyListText, formatTable, shortId } from '../command-tree/prompt-output'
import { listTerminals, terminalName } from '../command-tree/prompt-selectors'
import {
  assertMacHostCommands,
  listTailscaleMacs,
  readRemoteCompact,
  skippedHostLabel
} from './prompt-session-hosts'

const DEFAULT_IDLE_HOURS = 6

export type PruneSkipReason = 'caller' | 'recent' | 'busy' | 'unreadable'
export type PruneItem = {
  id: string
  name: string
  outcome: 'closed' | 'would-close' | 'skipped'
  reason?: PruneSkipReason | 'close-failed'
  host?: string
}

type PruneRow = Pick<
  RuntimeTerminalSummary,
  'handle' | 'connected' | 'verdict' | 'agentIdentity' | 'lastOutputAt'
>

/** 목록 한 줄만으로 거를 수 있는 것. null 이면 프로세스를 더 본다. 'ignore' 는 목록에 싣지도 않는다. */
export function pruneRowVerdict(
  row: PruneRow,
  options: { caller: string | undefined; now: number; idleMs: number }
): PruneSkipReason | 'ignore' | null {
  if (row.agentIdentity !== undefined || !row.connected || row.verdict === 'exited') {
    return 'ignore'
  }
  if (row.handle === options.caller) {
    return 'caller'
  }
  if (row.lastOutputAt === null || options.now - row.lastOutputAt < options.idleMs) {
    return 'recent'
  }
  return null
}

/** 셸만 떠 있고 그 밑에 도는 것이 없을 때만 null(닫아도 됨). */
export function pruneProcessVerdict(
  inspection: TerminalProcessInspection | null
): PruneSkipReason | null {
  if (!inspection || inspection.verdict === 'unverifiable' || !inspection.foregroundProcess) {
    return 'unreadable'
  }
  if (!isShellProcess(inspection.foregroundProcess)) {
    return 'busy'
  }
  if (inspection.hasChildProcesses || inspection.childProcessEvidence === 'children') {
    return 'busy'
  }
  return inspection.childProcessEvidence === 'unverifiable' ? 'unreadable' : null
}

async function inspect(
  client: RuntimeClient,
  handle: string
): Promise<TerminalProcessInspection | null> {
  try {
    return (
      await client.call<{ process: TerminalProcessInspection }>('terminal.inspectProcess', {
        terminal: handle,
        scanChildProcesses: true
      })
    ).result.process
  } catch {
    return null
  }
}

async function closeTerminal(client: RuntimeClient, handle: string): Promise<boolean> {
  try {
    const { close } = (
      await client.call<{ close: RuntimeTerminalClose }>('terminal.close', { terminal: handle })
    ).result
    return close.ptyStopVerdict !== 'live'
  } catch {
    return false
  }
}

export async function pruneLocal(
  client: RuntimeClient,
  options: { idleMs: number; dryRun: boolean }
): Promise<PruneItem[]> {
  const terminals = (await listTerminals(client)).result.terminals
  const caller = process.env.ORCA_TERMINAL_HANDLE
  const now = Date.now()
  const items: PruneItem[] = []
  for (const terminal of terminals) {
    const verdict = pruneRowVerdict(terminal, { caller, now, idleMs: options.idleMs })
    if (verdict === 'ignore') {
      continue
    }
    const base = { id: terminal.handle, name: terminalName(terminal) }
    const reason = verdict ?? pruneProcessVerdict(await inspect(client, terminal.handle))
    if (reason) {
      items.push({ ...base, outcome: 'skipped', reason })
    } else if (options.dryRun) {
      items.push({ ...base, outcome: 'would-close' })
    } else {
      items.push(
        (await closeTerminal(client, terminal.handle))
          ? { ...base, outcome: 'closed' }
          : { ...base, outcome: 'skipped', reason: 'close-failed' }
      )
    }
  }
  return items
}

function readIdleMs(flags: Map<string, string | boolean>): number {
  const raw = getOptionalStringFlag(flags, 'idle')
  if (raw === undefined) {
    return DEFAULT_IDLE_HOURS * 3_600_000
  }
  if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 24 * 30) {
    throw new RuntimeClientError('invalid_argument', '--idle takes hours from 1 to 720.')
  }
  return Number(raw) * 3_600_000
}

function label(item: PruneItem): string {
  return item.reason ? `${item.outcome} (${item.reason})` : item.outcome
}

export function formatPrune(result: {
  items: PruneItem[]
  hosts?: { host: string; skipped?: string }[]
}): string {
  const withHost = result.hosts !== undefined
  const rows = withHost
    ? (result.hosts ?? []).flatMap((entry) =>
        entry.skipped !== undefined
          ? [[entry.host, '-', skippedHostLabel(entry.skipped), '-']]
          : result.items
              .filter((item) => item.host === entry.host)
              .map((item) => [entry.host, shortId(item.id), item.name, label(item)])
      )
    : result.items.map((item) => [shortId(item.id), item.name, label(item)])
  if (rows.length === 0) {
    return emptyListText()
  }
  return formatTable(
    columnHeaders(withHost ? ['mac', 'id', 'name', 'action'] : ['id', 'name', 'action']),
    rows
  )
}

async function pruneAllHosts(ctx: HandlerContext, idleMs: number, dryRun: boolean) {
  assertMacHostCommands('--all-hosts')
  const idle = getOptionalStringFlag(ctx.flags, 'idle')
  const args = [
    'terminal',
    'prune',
    '--json',
    ...(dryRun ? ['--dry-run'] : []),
    ...(idle ? ['--idle', idle] : [])
  ]
  const lists = await Promise.all(
    (await listTailscaleMacs()).map(
      async (mac): Promise<{ host: string; items: PruneItem[]; skipped?: string }> => {
        try {
          if (mac.self) {
            return { host: mac.name, items: await pruneLocal(ctx.client, { idleMs, dryRun }) }
          }
          const items = await readRemoteCompact(mac.name, args)
          return Array.isArray(items)
            ? { host: mac.name, items: items as PruneItem[] }
            : { host: mac.name, items: [], skipped: 'unexpected reply' }
        } catch (error) {
          return {
            host: mac.name,
            items: [],
            skipped: error instanceof Error ? error.message : String(error)
          }
        }
      }
    )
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

export async function pruneTerminals(ctx: HandlerContext): Promise<void> {
  const idleMs = readIdleMs(ctx.flags)
  const dryRun = ctx.flags.get('dry-run') === true
  const result =
    ctx.flags.get('all-hosts') === true
      ? await pruneAllHosts(ctx, idleMs, dryRun)
      : { items: await pruneLocal(ctx.client, { idleMs, dryRun }), dryRun }
  printResult(
    { id: 'terminal-prune', ok: true, result, _meta: { runtimeId: 'terminal-prune' } },
    ctx.json,
    formatPrune
  )
}
