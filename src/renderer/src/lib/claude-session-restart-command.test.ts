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
  queue: vi.fn(),
  notify: vi.fn(),
  send: vi.fn()
}))

vi.mock('@/store', () => ({ useAppStore: { getState: () => stubs.state } }))
vi.mock('@/components/settings/provider-account-visibility', () => ({
  getProviderAccountActiveIdForView: () => 'next'
}))
vi.mock('@/i18n/i18n', () => ({ translate: (_key: string, value: string) => value }))
vi.mock('sonner', () => ({ toast: { warning: stubs.notify } }))
vi.mock('./claude-account-label', () => ({ getClaudeAccountLabel: () => '다음 계정' }))
vi.mock('./claude-running-session-fill', () => ({ fillClaudePaneSessionsFromProcesses: vi.fn() }))
vi.mock('./agent-account-restart-startup', () => ({
  resolveAgentAccountRestartResumeStartup: stubs.startup
}))
vi.mock('./claude-account-switch-restart', () => ({ queueClaudeRestartsWithContinue: stubs.queue }))
vi.mock('./claude-session-account-move', () => ({
  localClaudePanes: () => stubs.panes,
  claudeLaunchAccountId: () => 'next'
}))
vi.mock('./claude-usage-limit-sessions', () => ({
  claudeContinueLine: () => '계속',
  findClaudeSessionsStoppedAtUsageLimit: () => Promise.resolve(stubs.stopped),
  isHeldAtUsageLimitPicker: () => false,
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
    stubs.panes = []
    stubs.stopped = []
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

  it('continues only the earliest already-open copy of the same conversation', async () => {
    const older = { ...pane('older', 1, `${accountHome}/next/home`), sessionId: 'same' }
    const later = { ...pane('later', 2, `${accountHome}/next/home`), sessionId: 'same' }
    stubs.panes = [later, older]
    stubs.stopped = [later, older]
    expect((await restart()).sessions).toMatchObject([
      { tabId: 'later', outcome: 'skipped', reason: 'duplicate-session', primaryName: 'older' },
      { tabId: 'older', outcome: 'continued' }
    ])
    expect(stubs.notify).toHaveBeenCalledTimes(1)
    expect(stubs.send).toHaveBeenCalledTimes(1)
    expect(stubs.send.mock.calls[0][0]).toMatchObject({ tabId: 'older' })
  })

  it('queues the restart while the user is answering and reports that wait', async () => {
    const old = pane('approval', 1, `${accountHome}/old/home`)
    stubs.panes = [old]
    stubs.state.agentStatusByPaneKey[makePaneKey(old.tabId, leafId)] = { state: 'blocked' }
    expect((await restart()).sessions[0]).toMatchObject({ outcome: 'waiting-user' })
    expect(stubs.queue).toHaveBeenCalledTimes(1)
  })
})
