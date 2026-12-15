import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makePaneKey } from '../../../shared/stable-pane-id'
import type { ClaudeRateLimitAccountsState } from '../../../shared/managed-account-types'
import { handleClaudeSessionRestartRequest } from './claude-session-restart-command'
import type { LocalClaudePane } from './claude-session-account-move'

const stubs = vi.hoisted(() => ({
  state: { agentStatusByPaneKey: {} as Record<string, unknown>, settings: {} },
  panes: [] as LocalClaudePane[],
  stopped: [] as LocalClaudePane[],
  startup: vi.fn(),
  processes: vi.fn(),
  queue: vi.fn(),
  notify: vi.fn(),
  send: vi.fn(),
  failures: [] as { tabId: string; leafId: string; ptyId: string; reason?: string }[],
  retry: vi.fn(),
  holds: new Map<string, { copyTo: string; stepsToCopy: number }>(),
  choose: vi.fn()
}))

vi.mock('@/store', () => ({ useAppStore: { getState: () => stubs.state } }))
vi.mock('@/components/settings/provider-account-visibility', () => ({
  getProviderAccountActiveIdForView: () => 'next'
}))
vi.mock('@/i18n/i18n', () => ({ translate: (_key: string, value: string) => value }))
vi.mock('sonner', () => ({ toast: { warning: stubs.notify } }))
vi.mock('./claude-account-label', () => ({ getClaudeAccountLabel: () => '다음 계정' }))
vi.mock('./claude-running-session-fill', () => ({
  fillClaudePaneSessionsFromProcesses: vi.fn(),
  recentClaudeProcessPanes: stubs.processes
}))
vi.mock('./agent-account-restart-startup', () => ({
  resolveAgentAccountRestartResumeStartup: stubs.startup
}))
vi.mock('./claude-account-switch-restart', () => ({ queueClaudeRestartsWithContinue: stubs.queue }))
vi.mock('./claude-session-account-move', () => ({
  localClaudePanes: () => stubs.panes,
  claudeLaunchAccountId: () => 'next'
}))
vi.mock('./claude-account-mismatch-answer', () => ({
  chooseCopyInAccountMismatchPicker: stubs.choose
}))
vi.mock('./claude-resume-failure', () => ({
  getClaudeResumeFailures: () => stubs.failures,
  retryClaudeResume: stubs.retry
}))
vi.mock('./claude-usage-limit-sessions', () => ({
  claudeContinueLine: () => '계속',
  findClaudeSessionsStoppedAtUsageLimit: () => Promise.resolve(stubs.stopped),
  isHeldAtUsageLimitPicker: () => false,
  accountMismatchPickerHold: (ptyId: string) => stubs.holds.get(ptyId) ?? null,
  sendContinueWhenReady: stubs.send
}))

const leafId = '0b9c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d'
const accountHome = '/prompt/claude-profiles'
const host = {
  activeAccountId: 'next',
  systemDefaultHome: '/person/.claude',
  accounts: []
} as ClaudeRateLimitAccountsState

function pane(tabId: string, createdAt: number, folder?: string): LocalClaudePane {
  return {
    tabId,
    leafId,
    ptyId: tabId,
    worktreeId: 'workspace',
    tab: { createdAt, title: tabId } as LocalClaudePane['tab'],
    laneKey: 'local',
    inLane: true,
    transcriptPath: undefined,
    runningConfigDir: folder,
    sessionId: tabId
  }
}

async function restart() {
  return handleClaudeSessionRestartRequest({ limitedOnly: false }, async () => host)
}

describe('Claude account restart request', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    stubs.processes.mockReturnValue(null)
    stubs.panes = []
    stubs.stopped = []
    stubs.failures = []
    stubs.holds.clear()
    stubs.state.agentStatusByPaneKey = {}
    stubs.startup.mockReturnValue({ command: 'claude' })
  })

  it('moves a running account read from the process without a transcript, leaving custom folders alone', async () => {
    const old = pane('old', 1, `${accountHome}/old/home`)
    const custom = pane('custom', 2, '/person/custom')
    const unknown = pane('unknown', 3)
    stubs.panes = [old, custom, unknown]
    expect((await restart()).sessions).toMatchObject([
      { tabId: 'old', outcome: 'restarting' },
      { tabId: 'custom', outcome: 'skipped', reason: 'own-folder' },
      { tabId: 'unknown', outcome: 'skipped', reason: 'unknown-account' }
    ])
    expect(stubs.queue.mock.calls[0][0]).toEqual([
      { tabId: 'old', leafId, ptyId: 'old', worktreeId: 'workspace' }
    ])
  })

  it('can move a limit-stopped session with an unreadable folder if it can resume', async () => {
    const stopped = pane('stopped', 1)
    stubs.panes = [stopped]
    stubs.stopped = [stopped]
    expect((await restart()).sessions[0]).toMatchObject({ outcome: 'restarting', limited: true })
  })

  it('restarts the newest and only running tab when two older status rows remain', async () => {
    const older = { ...pane('done', 1, `${accountHome}/old/home`), sessionId: 'same' }
    const blocked = { ...pane('blocked', 2, `${accountHome}/old/home`), sessionId: 'same' }
    const live = { ...pane('live', 3, `${accountHome}/old/home`), sessionId: 'same' }
    stubs.panes = [older, blocked, live]
    stubs.state.agentStatusByPaneKey = {
      [makePaneKey(older.tabId, leafId)]: { state: 'done' },
      [makePaneKey(blocked.tabId, leafId)]: { state: 'blocked' }
    }
    stubs.stopped = [older, blocked, live]
    stubs.processes.mockReturnValue(new Map([[makePaneKey(live.tabId, leafId), new Set(['same'])]]))
    expect(
      (await handleClaudeSessionRestartRequest({ limitedOnly: true }, async () => host)).sessions
    ).toMatchObject([{ tabId: 'live', limited: true, outcome: 'restarting' }])
    expect(stubs.notify).not.toHaveBeenCalled()
    expect(stubs.queue.mock.calls[0][0]).toMatchObject([{ tabId: 'live' }])
  })

  it.each([true, false])(
    'keeps the earliest copy with two live sessions or an unavailable probe (%s)',
    async (readable) => {
      const older = { ...pane('older', 1, `${accountHome}/next/home`), sessionId: 'same' }
      const later = { ...pane('later', 2, `${accountHome}/next/home`), sessionId: 'same' }
      stubs.panes = [later, older]
      if (readable) {
        stubs.processes.mockReturnValue(
          new Map([older, later].map((tab) => [makePaneKey(tab.tabId, leafId), new Set(['same'])]))
        )
      }
      stubs.stopped = [later, older]
      expect((await restart()).sessions).toMatchObject([
        { tabId: 'later', outcome: 'skipped', reason: 'duplicate-session', primaryName: 'older' },
        { tabId: 'older', outcome: 'continued' }
      ])
      expect(stubs.notify).toHaveBeenCalledTimes(1)
      expect(stubs.send).toHaveBeenCalledTimes(1)
      expect(stubs.send.mock.calls[0][0]).toMatchObject({ tabId: 'older' })
    }
  )

  it('queues the restart while the user is answering and reports that wait', async () => {
    const old = pane('approval', 1, `${accountHome}/old/home`)
    stubs.panes = [old]
    stubs.state.agentStatusByPaneKey[makePaneKey(old.tabId, leafId)] = { state: 'blocked' }
    expect((await restart()).sessions[0]).toMatchObject({ outcome: 'waiting-user' })
    expect(stubs.queue).toHaveBeenCalledTimes(1)
  })

  it('reopens failed sessions in their window and only touches limit-stopped running ones with --broken', async () => {
    const working = pane('working', 1, `${accountHome}/old/home`)
    const stopped = pane('stopped', 2, `${accountHome}/old/home`)
    stubs.panes = [working, stopped]
    stubs.stopped = [stopped]
    stubs.failures = [
      { tabId: 'shell', leafId, ptyId: 'shell', reason: 'launch-command-error' },
      { tabId: 'elsewhere', leafId, ptyId: 'elsewhere' }
    ]

    const result = await handleClaudeSessionRestartRequest(
      { limitedOnly: false, broken: true },
      async () => host
    )

    expect(stubs.retry.mock.calls).toEqual([['shell'], ['elsewhere']])
    expect(result.sessions.map((session) => [session.tabId, session.outcome])).toEqual([
      ['shell', 'reopening'],
      ['elsewhere', 'reopening'],
      ['stopped', 'restarting']
    ])
    expect(result.sessions[0]?.reason).toBe('launch-command-error')
  })

  it('leaves other failed sessions alone when one session is named', async () => {
    stubs.failures = [
      { tabId: 'shell', leafId, ptyId: 'shell' },
      { tabId: 'other', leafId, ptyId: 'other' }
    ]
    await handleClaudeSessionRestartRequest(
      { limitedOnly: false, broken: true, panes: [{ tabId: 'shell', leafId }] },
      async () => host
    )
    expect(stubs.retry.mock.calls).toEqual([['shell']])
  })

  it('answers the other-account picker in place when it offers the selected login', async () => {
    const held = pane('held', 1, `${accountHome}/next/home`)
    stubs.panes = [held]
    stubs.stopped = [held]
    stubs.holds.set('held', { copyTo: 'Next@runners.im', stepsToCopy: 2 })
    stubs.choose.mockResolvedValue(true)
    const withEmail = {
      ...host,
      accounts: [{ id: 'next', email: 'next@runners.im' }]
    } as ClaudeRateLimitAccountsState
    const result = await handleClaudeSessionRestartRequest(
      { limitedOnly: false, broken: true },
      async () => withEmail
    )
    expect(result.sessions).toMatchObject([
      { tabId: 'held', outcome: 'continued', reason: 'account-picker' }
    ])
    await vi.waitFor(() => expect(stubs.send).toHaveBeenCalledTimes(1))
    expect(stubs.choose.mock.calls[0][1]).toBe('Next@runners.im')
    expect(stubs.queue).not.toHaveBeenCalled()
  })

  it('restarts a session whose other-account picker offers a different login', async () => {
    const held = pane('held', 1, `${accountHome}/next/home`)
    stubs.panes = [held]
    stubs.stopped = [held]
    stubs.holds.set('held', { copyTo: 'old@runners.im', stepsToCopy: 2 })
    expect((await restart()).sessions[0]).toMatchObject({ outcome: 'restarting' })
    expect(stubs.choose).not.toHaveBeenCalled()
  })
})
