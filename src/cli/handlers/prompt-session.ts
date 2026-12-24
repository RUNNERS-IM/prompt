import { resolveCliLocale } from '../command-tree/cli-surface'
import type { CommandHandler, HandlerContext } from '../dispatch'
import { dispatch } from '../dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../flags'
import { printResult } from '../format'
import { getOptionalWorktreeSelector, getTerminalHandle } from '../selectors'
import { RuntimeClientError } from '../runtime/types'
import type { PromptClaudeRestartResult } from '../../shared/prompt-claude-login-sync'
import { columnHeaders, emptyListText, formatTable, shortId } from '../command-tree/prompt-output'
import {
  listTerminals,
  resolvePromptProjectSelector,
  terminalName,
  resolvePromptTerminalSelector
} from '../command-tree/prompt-selectors'
import { terminalRow } from './prompt-lists'
import { assertNoAttachWithoutHost, sendToHost } from './prompt-session-hosts'
import { listAllHosts, listLocalSessions, type SessionItem } from './prompt-session-listing'
import { compactSessions } from './prompt-session-compact'
import { dedupeSessions } from './prompt-session-dedupe'
import { printSessionList, resumeIntoSleepingTab } from './prompt-session-saved-tabs'
import { acquireResumeLock } from './prompt-session-resume-lock'

function formatSessionItems(result: { items: SessionItem[] }): string {
  if (result.items.length === 0) {
    return emptyListText()
  }
  const now = Date.now()
  return formatTable(
    columnHeaders(['id', 'name', 'project', 'state', 'last', 'resume']),
    result.items.map((item) => [...terminalRow(item, now), item.resumeId ?? '-'])
  )
}

async function sessionHandle(ctx: HandlerContext): Promise<string> {
  const selector = getOptionalStringFlag(ctx.flags, 'session')
  if (selector) {
    return await resolvePromptTerminalSelector(ctx.client, selector, {
      agentsOnly: true
    })
  }
  // No selector: the session in the calling terminal, like the terminal commands.
  return await getTerminalHandle(new Map(), ctx.cwd, ctx.client)
}

/** Run a terminal command against the session's terminal, keeping every other flag. */
function onSessionTerminal(
  terminalCommand: string,
  adapt: (flags: Map<string, string | boolean>) => void = () => {},
  handler?: CommandHandler
): CommandHandler {
  return async (ctx) => {
    const flags = new Map(ctx.flags)
    const selector = getOptionalStringFlag(ctx.flags, 'session')
    flags.delete('session')
    // Without a selector the terminal command targets the calling terminal itself.
    if (selector) {
      flags.set(
        'terminal',
        await resolvePromptTerminalSelector(ctx.client, selector, {
          agentsOnly: true
        })
      )
    }
    adapt(flags)
    await (handler
      ? handler({ ...ctx, flags })
      : dispatch(['terminal', terminalCommand], { ...ctx, flags }))
  }
}

type SessionMove = {
  handle: string
  tabId?: string
  moved: boolean
  worktreeId?: string
  reason?: string
}

function moveNextSteps(reason: string | undefined, handle: string): string[] {
  if (reason === 'running-program' || reason === 'idle-unknown') {
    // A running agent cannot change folders; reopening the conversation is the way across.
    return [
      `Wait until it is idle and retry, or close it with \`prompt session close ${shortId(handle)}\` and reopen it with \`prompt session resume <resume-id> --workspace <target>\`.`
    ]
  }
  return []
}

// Resume ids are typed into a shell; anything outside this set could run as shell syntax.
const RESUME_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/

function resumeCommand(agent: string, resumeId: string): string {
  if (agent === 'claude') {
    return `claude --resume ${resumeId}`
  }
  if (agent === 'codex') {
    return `codex resume ${resumeId}`
  }
  throw new RuntimeClientError('invalid_argument', '--agent must be claude or codex.')
}

type PaneTerminal = { handle: string; name: string }

function formatRestart(
  result: PromptClaudeRestartResult,
  terminals: Map<string, PaneTerminal>
): string {
  if (result.sessions.length === 0) {
    return emptyListText()
  }
  return formatTable(
    columnHeaders(['id', 'name', 'limit', 'action']),
    result.sessions.map((session) => {
      const terminal = terminals.get(`${session.tabId}:${session.leafId}`)
      const ko = resolveCliLocale() === 'ko'
      const action =
        session.outcome === 'reopening'
          ? ko
            ? `같은 창에서 다시 여는 중 (전에 실패한 까닭: ${session.reason ?? '모름'})`
            : `Reopening in its window (failed before: ${session.reason ?? 'unknown'})`
          : session.outcome === 'waiting-user'
            ? ko
              ? '사용자 답 기다림'
              : 'Waiting for your answer'
            : session.reason === 'unknown-account'
              ? ko
                ? '계정 폴더를 못 읽음 (unknown-account)'
                : 'Could not read the account folder (unknown-account)'
              : session.reason === 'duplicate-session'
                ? ko
                  ? `같은 대화는 ‘${session.primaryName ?? '-'}’에서 이어갑니다. 이 창에는 보내지 않았습니다.`
                  : `The same conversation is open in “${session.primaryName ?? '-'}”. Nothing was sent to this window.`
                : session.reason
                  ? `${session.outcome} (${session.reason})`
                  : session.outcome
      return [
        terminal ? shortId(terminal.handle) : '-',
        terminal?.name ?? '-',
        session.limited ? 'stopped' : '-',
        action
      ]
    })
  )
}

/** Which sessions `prompt session restart` looks at: one, or all of this Mac's (undefined). */
async function restartPanes(
  ctx: HandlerContext
): Promise<{ tabId: string; leafId: string }[] | undefined> {
  const all = ctx.flags.get('all') === true
  const limited = ctx.flags.get('limited') === true
  const broken = ctx.flags.get('broken') === true
  if (!getOptionalStringFlag(ctx.flags, 'session') && (all || limited || broken)) {
    return undefined
  }
  const handle = await sessionHandle(ctx)
  const terminal = (await listTerminals(ctx.client)).result.terminals.find(
    (candidate) => candidate.handle === handle
  )
  if (!terminal) {
    throw new RuntimeClientError('selector_not_found', `Session ${shortId(handle)} is not open.`)
  }
  return [{ tabId: terminal.tabId, leafId: terminal.leafId }]
}

export const PROMPT_SESSION_HANDLERS: Record<string, CommandHandler> = {
  'prompt session list': async (ctx) => {
    if (ctx.flags.get('all-hosts') === true) {
      await listAllHosts(ctx)
      return
    }
    const { flags, client, cwd } = ctx
    const projectFlag = getOptionalStringFlag(flags, 'project')
    const project = projectFlag ? await resolvePromptProjectSelector(client, projectFlag) : null
    const worktree = await getOptionalWorktreeSelector(flags, 'workspace', cwd, client)
    const { response, items: sessions } = await listLocalSessions(client, worktree)
    const projectId = project?.startsWith('id:') ? project.slice(3) : null
    const items = sessions.filter((item) => !projectFlag || item.project?.id === projectId)
    await printSessionList(
      ctx,
      response,
      items,
      Boolean(projectFlag || worktree),
      formatSessionItems
    )
  },
  'prompt session resume': async (ctx) => {
    const resumeId = getRequiredStringFlag(ctx.flags, 'resume-id').trim()
    if (!RESUME_ID.test(resumeId)) {
      throw new RuntimeClientError(
        'invalid_argument',
        'The resume id may contain only letters, digits, ".", "_", ":", and "-".'
      )
    }
    const agent = getOptionalStringFlag(ctx.flags, 'agent') ?? 'claude'
    const command = resumeCommand(agent, resumeId)
    const terminals = (await listTerminals(ctx.client)).result.terminals
    const live = terminals.find((terminal) => terminal.agentSessionId === resumeId)
    if (live) {
      // Two terminals writing one conversation would interleave its transcript.
      throw new RuntimeClientError(
        'already_open',
        `Session ${shortId(live.handle)} is already running this conversation.`,
        {
          id: live.handle,
          nextSteps: [`Use \`prompt session read ${shortId(live.handle)}\`.`]
        }
      )
    }
    // 이 대화를 든 잠든 탭이 있으면 새 탭을 만들지 않고 그 탭을 깨운다(2026-12-23 m3 탭 두 벌).
    if (await resumeIntoSleepingTab(ctx, terminals, resumeId)) {
      return
    }
    // 같은 때 온 두 resume 이 둘 다 위 검사를 지나치지 않게, 대화 번호로 잠근다.
    const target =
      getOptionalStringFlag(ctx.flags, 'environment') ??
      getOptionalStringFlag(ctx.flags, 'pairing-code') ??
      getOptionalStringFlag(ctx.flags, 'host') ??
      'local'
    if (!acquireResumeLock(`${target}:${agent}:${resumeId}`)) {
      throw new RuntimeClientError(
        'already_open',
        'This conversation is already being reopened. Check `prompt session list` in a minute.'
      )
    }
    const flags = new Map<string, string | boolean>([['command', command]])
    for (const [from, to] of [
      ['workspace', 'worktree'],
      ['name', 'title'],
      ['focus', 'focus']
    ] as const) {
      const value = ctx.flags.get(from)
      if (value !== undefined) {
        flags.set(to, value)
      }
    }
    for (const global of ['json', 'environment', 'pairing-code', 'host']) {
      const value = ctx.flags.get(global)
      if (value !== undefined) {
        flags.set(global, value)
      }
    }
    await dispatch(['terminal', 'create'], { ...ctx, flags })
  },
  'prompt session move': async (ctx) => {
    if (!ctx.flags.has('workspace')) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Pass --workspace as the target. Find one with `prompt workspace list --project <project>`.'
      )
    }
    // Resolve the target first so a typo reports selector_not_found before anything moves.
    const worktree = await getOptionalWorktreeSelector(ctx.flags, 'workspace', ctx.cwd, ctx.client)
    const handle = await sessionHandle(ctx)
    const result = await ctx.client.call<{ move: SessionMove }>('terminal.moveToWorkspace', {
      terminal: handle,
      worktree
    })
    const { move } = result.result
    if (!move.moved) {
      throw new RuntimeClientError(
        'not_moved',
        `Session ${shortId(handle)} was not moved: ${move.reason ?? 'failed'}. Nothing was changed.`,
        {
          id: handle,
          reason: move.reason ?? 'failed',
          nextSteps: moveNextSteps(move.reason, handle)
        }
      )
    }
    printResult(
      result,
      ctx.json,
      ({ move: moved }) => `moved  ${shortId(moved.handle)} → workspace ${moved.worktreeId ?? '-'}`
    )
  },
  // --tab closes the whole tab and waits until the close is persisted.
  'prompt session close': onSessionTerminal('close', (flags) => flags.set('tab', true)),
  'prompt session rename': onSessionTerminal('rename', (flags) => {
    const name = flags.get('name')
    flags.delete('name')
    if (name !== undefined) {
      flags.set('title', name === true ? '' : name)
    }
  }),
  'prompt session read': onSessionTerminal('read'),
  'prompt session send': async (ctx) => {
    if (ctx.flags.has('ssh-host')) {
      process.stdout.write(await sendToHost(ctx.flags, ctx.cwd))
      return
    }
    assertNoAttachWithoutHost(ctx.flags)
    const { guardedSessionSendHandler } = await import('./terminal-send.js')
    await onSessionTerminal('send', undefined, guardedSessionSendHandler)(ctx)
  },
  'prompt session wait': onSessionTerminal('wait'),
  'prompt session compact': compactSessions,
  'prompt session dedupe': dedupeSessions,
  'prompt session restart': async (ctx) => {
    const panes = await restartPanes(ctx)
    const continueText = getOptionalStringFlag(ctx.flags, 'continue')
    const [result, terminals] = await Promise.all([
      ctx.client.call<PromptClaudeRestartResult>('accounts.restartClaudeSessions', {
        ...(panes ? { panes } : {}),
        limitedOnly: ctx.flags.get('limited') === true,
        ...(ctx.flags.get('broken') === true ? { broken: true } : {}),
        ...(continueText ? { continueText } : {})
      }),
      listTerminals(ctx.client)
    ])
    const byPane = new Map(
      terminals.result.terminals.map((terminal) => [
        `${terminal.tabId}:${terminal.leafId}`,
        { handle: terminal.handle, name: terminalName(terminal) }
      ])
    )
    printResult(result, ctx.json, (sessions) => formatRestart(sessions, byPane))
  }
}
