import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { inspect, toastError, state, readScreen, findTerminal } = vi.hoisted(() => ({
  inspect: vi.fn(),
  toastError: vi.fn(),
  readScreen: vi.fn(),
  findTerminal: vi.fn(),
  state: {
    terminalLayoutsByTabId: {
      tab: { ptyIdsByLeafId: { leaf: 'pty' } },
      tab2: { ptyIdsByLeafId: { leaf: 'pty2' } }
    },
    tabsByWorktree: {} as Record<string, { id: string; title: string }[]>,
    queuePaneAccountRestarts: vi.fn()
  }
}))

vi.mock('sonner', () => ({ toast: { error: toastError, dismiss: vi.fn() } }))
vi.mock('@/components/ui/sonner', () => ({ INLINE_ACTION_CLASS_NAMES: {} }))
vi.mock('@/i18n/i18n', () => ({
  translate: (_key: string, fallback: string) => fallback
}))
vi.mock('@/store', () => ({ useAppStore: { getState: () => state } }))
vi.mock('@/runtime/runtime-terminal-inspection', () => ({
  inspectRuntimeTerminalProcess: inspect
}))
vi.mock('@/runtime/runtime-rpc-client', () => ({ callRuntimeRpc: readScreen }))
vi.mock('@/runtime/runtime-client-target', () => ({
  runtimeTargetForOwnerEnvironment: () => ({ kind: 'local' })
}))
vi.mock('@/lib/worktree-runtime-owner', () => ({
  runtimeEnvironmentIdOrLocalUnlessTwin: () => null
}))
vi.mock('./active-agent-note-target', () => ({ findActiveRuntimeTerminal: findTerminal }))

import {
  getClaudeResumeFailures,
  isClaudeResumeStartPending,
  retryClaudeResume,
  takeClaudeResumeRetryStartup,
  resetClaudeResumeAutoRetriesForTests,
  watchBareShellClaudeRestore,
  watchClaudeResumeStart
} from './claude-resume-failure'

const startup = {
  command: 'claude --resume id',
  startupCommandDelivery: 'shell-ready' as const,
  launchAgent: 'claude' as const
}
const pane = { tabId: 'tab', leafId: 'leaf', ptyId: 'pty', startup }

function foregroundSequence(names: string[]): void {
  let index = 0
  inspect.mockImplementation(async () => ({
    foregroundProcess: names[Math.min(index++, names.length - 1)]
  }))
}

const recordAgentResume = vi.fn(async () => {})

function recordedStages(): string[] {
  return recordAgentResume.mock.calls.map(
    (call) => (call as unknown as [{ stage: string }])[0].stage
  )
}

/** 처음 실패는 저절로 한 번 다시 열고, 다시 연 것도 같은 모양으로 실패하게 한다. */
async function failAndAutoRetryFail(sequence: string[], waitMs: number): Promise<void> {
  foregroundSequence(sequence)
  watchClaudeResumeStart(pane)
  await vi.advanceTimersByTimeAsync(waitMs)
  expect(getClaudeResumeFailures()).toEqual([])
  await vi.advanceTimersByTimeAsync(5_000)
  expect(state.queuePaneAccountRestarts).toHaveBeenCalledWith(['pty'], 'claude')
  takeClaudeResumeRetryStartup('pty')
  foregroundSequence(sequence)
  watchClaudeResumeStart(pane)
  await vi.advanceTimersByTimeAsync(waitMs)
}

describe('watchClaudeResumeStart', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('window', globalThis)
    vi.stubGlobal('api', { diagnostics: { recordAgentResume } })
    toastError.mockClear()
    recordAgentResume.mockClear()
    state.queuePaneAccountRestarts.mockClear()
  })

  afterEach(() => {
    resetClaudeResumeAutoRetriesForTests()
    retryClaudeResume('pty')
    retryClaudeResume('pty2')
    takeClaudeResumeRetryStartup('pty')
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('reopens once, then reports a Claude that exits back to the shell again', async () => {
    await failAndAutoRetryFail(['zsh', 'claude', 'zsh'], 4000)
    expect(getClaudeResumeFailures().map((failure) => failure.ptyId)).toEqual(['pty'])
    expect(toastError).toHaveBeenCalledOnce()
    expect(recordedStages()).toEqual(['resume-failed', 'auto-retry-failed'])
  })

  it('records a recovery when the automatic reopen starts Claude', async () => {
    foregroundSequence(['zsh', 'claude', 'zsh'])
    watchClaudeResumeStart(pane)
    await vi.advanceTimersByTimeAsync(9000)
    takeClaudeResumeRetryStartup('pty')
    foregroundSequence(['claude'])
    watchClaudeResumeStart(pane)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(recordedStages()).toEqual(['resume-failed', 'auto-retry-recovered'])
    expect(getClaudeResumeFailures()).toEqual([])
    expect(toastError).not.toHaveBeenCalled()
  })

  it('treats a verified empty foreground as the shell', async () => {
    let polls = 0
    inspect.mockImplementation(async () =>
      polls++ === 0
        ? { foregroundProcess: 'claude' }
        : {
            foregroundProcess: null,
            foregroundProcessEvidence: { verdict: 'live' }
          }
    )
    watchClaudeResumeStart(pane)
    await vi.advanceTimersByTimeAsync(4000)
    expect(recordedStages()).toEqual(['resume-failed'])
  })

  it('stays quiet once Claude keeps running', async () => {
    foregroundSequence(['zsh', 'claude'])
    watchClaudeResumeStart(pane)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(getClaudeResumeFailures()).toEqual([])
  })

  it('does not blame the resume for startup tools run by the shell profile', async () => {
    foregroundSequence(['zsh', 'git', 'zsh', 'claude'])
    watchClaudeResumeStart(pane)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(getClaudeResumeFailures()).toEqual([])
  })

  it('reports a shell that never starts Claude only at the deadline', async () => {
    foregroundSequence(['zsh'])
    watchClaudeResumeStart(pane)
    await vi.advanceTimersByTimeAsync(40_000)
    expect(getClaudeResumeFailures()).toEqual([])
    expect(isClaudeResumeStartPending('tab', 'leaf')).toBe(true)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(recordedStages()).toEqual(['resume-failed'])
    expect(isClaudeResumeStartPending('tab', 'leaf')).toBe(false)
  })

  it('names a shell that could not run the launch command', async () => {
    state.tabsByWorktree = { wt: [{ id: 'tab', title: 'Claude' }] }
    findTerminal.mockResolvedValue({ handle: 'term_1' })
    readScreen.mockResolvedValue({
      terminal: {
        tail: ['/tmp/prompt-launch-1.sh:2: command not found: \u0015claude', 'runners@mac sense %']
      }
    })
    foregroundSequence(['zsh'])
    watchClaudeResumeStart(pane)
    await vi.advanceTimersByTimeAsync(50_000)
    expect(getClaudeResumeFailures()[0]?.reason).toBe('launch-command-error')
    expect(recordAgentResume).toHaveBeenLastCalledWith(
      expect.objectContaining({ stage: 'resume-failed', reason: 'launch-command-error' })
    )
    expect(toastError.mock.calls[0]?.[1]?.description).toBe('Claude · Launch command failed')
    // 다시 해도 같은 오류라 저절로 다시 열지 않는다.
    await vi.advanceTimersByTimeAsync(20_000)
    expect(state.queuePaneAccountRestarts).not.toHaveBeenCalled()
    state.tabsByWorktree = {}
  })

  it('falls back to whether Claude appeared when the screen cannot be read', async () => {
    foregroundSequence(['zsh', 'claude', 'zsh'])
    watchClaudeResumeStart(pane)
    await vi.advanceTimersByTimeAsync(4000)
    expect(recordAgentResume).toHaveBeenLastCalledWith(
      expect.objectContaining({ stage: 'resume-failed', reason: 'agent-exited' })
    )
  })

  it('spaces out automatic reopens when several tabs fail together', async () => {
    foregroundSequence(['zsh'])
    watchClaudeResumeStart(pane)
    watchClaudeResumeStart({ ...pane, tabId: 'tab2', ptyId: 'pty2' })
    await vi.advanceTimersByTimeAsync(46_000)
    expect(state.queuePaneAccountRestarts).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(state.queuePaneAccountRestarts).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(3_000)
    expect(state.queuePaneAccountRestarts).toHaveBeenCalledTimes(2)
    takeClaudeResumeRetryStartup('pty2')
  })

  it('retries with the startup that failed', async () => {
    await failAndAutoRetryFail(['claude', 'zsh'], 4000)
    state.queuePaneAccountRestarts.mockClear()
    retryClaudeResume('pty')
    expect(state.queuePaneAccountRestarts).toHaveBeenCalledWith(['pty'], 'claude')
    expect(takeClaudeResumeRetryStartup('pty')).toBe(startup)
    expect(getClaudeResumeFailures()).toEqual([])
  })

  it('records a failed resume on this computer only', async () => {
    foregroundSequence(['zsh', 'claude', 'zsh'])
    watchClaudeResumeStart(pane)
    await vi.advanceTimersByTimeAsync(4000)
    expect(recordedStages()).toEqual(['resume-failed'])
  })

  it('reopens a bare-shell Claude tab once when it stays at the shell', async () => {
    foregroundSequence(['zsh'])
    watchBareShellClaudeRestore(pane)
    await vi.advanceTimersByTimeAsync(40_000)
    expect(state.queuePaneAccountRestarts).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(state.queuePaneAccountRestarts).toHaveBeenCalledWith(['pty'], 'claude')
    expect(takeClaudeResumeRetryStartup('pty')).toBe(startup)
    // 다시 연 탭은 기존 감시가 이어 받는다. 떴으면 회복으로 기록한다.
    foregroundSequence(['claude'])
    watchClaudeResumeStart(pane)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(recordedStages()).toEqual(['bare-shell-auto-retry', 'auto-retry-recovered'])
    expect(getClaudeResumeFailures()).toEqual([])
  })

  it('shows the retry row when the automatic reopen also fails', async () => {
    foregroundSequence(['zsh'])
    watchBareShellClaudeRestore(pane)
    await vi.advanceTimersByTimeAsync(50_000)
    takeClaudeResumeRetryStartup('pty')
    watchClaudeResumeStart(pane)
    await vi.advanceTimersByTimeAsync(50_000)
    expect(recordedStages()).toEqual(['bare-shell-auto-retry', 'auto-retry-failed'])
    expect(getClaudeResumeFailures()).toHaveLength(1)
    expect(toastError).toHaveBeenCalledOnce()
  })

  it('leaves a bare-shell tab alone once the user starts something', async () => {
    foregroundSequence(['zsh', 'claude'])
    watchBareShellClaudeRestore(pane)
    await vi.advanceTimersByTimeAsync(60_000)
    foregroundSequence(['zsh', 'vim'])
    watchBareShellClaudeRestore(pane)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(state.queuePaneAccountRestarts).not.toHaveBeenCalled()
    expect(recordedStages()).toEqual([])
  })

  it('keeps working when the diagnostics bridge is missing', async () => {
    vi.stubGlobal('api', undefined)
    await failAndAutoRetryFail(['zsh', 'claude', 'zsh'], 4000)
    expect(getClaudeResumeFailures()).toHaveLength(1)
  })
})
