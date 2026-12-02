import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makePaneKey } from '../../../shared/stable-pane-id'
import {
  isClaudeSessionRunningElsewhere,
  noteClaudeResumeLaunch,
  resetClaudeResumeDuplicateGuardForTests
} from './claude-resume-duplicate-guard'

vi.mock('./claude-running-session-fill', () => ({ recentClaudeProcessPanes: () => null }))

const SESSION = '3778e012-0000-4000-8000-000000000001'
const LEAF_A = '0195f2ce-1111-4000-8000-00000000000a'
const LEAF_B = '0195f2ce-1111-4000-8000-00000000000b'
const PANE_A = makePaneKey('tab-a', LEAF_A)
const PANE_B = makePaneKey('tab-b', LEAF_B)

function stateWith(options: { bPty?: string; pending?: Record<string, 'claude'> } = {}) {
  return {
    agentStatusByPaneKey: {
      [PANE_B]: {
        agentType: 'claude',
        providerSession: { key: 'session_id', id: SESSION }
      }
    },
    terminalLayoutsByTabId: options.bPty
      ? { 'tab-b': { ptyIdsByLeafId: { [LEAF_B]: options.bPty } } }
      : {},
    pendingPaneAccountRestarts: options.pending ?? {}
  } as unknown as Parameters<typeof isClaudeSessionRunningElsewhere>[0]
}

describe('isClaudeSessionRunningElsewhere', () => {
  beforeEach(() => resetClaudeResumeDuplicateGuardForTests())

  it('sees another live pane on the same conversation', () => {
    expect(isClaudeSessionRunningElsewhere(stateWith({ bPty: 'pty-b' }), SESSION, PANE_A)).toBe(
      true
    )
  })

  it('uses confirmed process evidence instead of a leftover pane status', () => {
    const state = stateWith({ bPty: 'pty-b' })
    expect(isClaudeSessionRunningElsewhere(state, SESSION, PANE_A, 2000, 'claude', new Map())).toBe(
      false
    )
    expect(
      isClaudeSessionRunningElsewhere(
        state,
        SESSION,
        PANE_A,
        2000,
        'claude',
        new Map([[PANE_B, new Set([SESSION])]])
      )
    ).toBe(true)
    expect(
      isClaudeSessionRunningElsewhere(
        state,
        SESSION,
        PANE_A,
        2000,
        'claude',
        new Map([[PANE_B, new Set(['other'])]])
      )
    ).toBe(false)
    expect(
      isClaudeSessionRunningElsewhere(
        state,
        SESSION,
        PANE_A,
        2000,
        'claude',
        new Map([[PANE_B, null]])
      )
    ).toBe(true)
    expect(isClaudeSessionRunningElsewhere(state, SESSION, PANE_A, 2000, 'claude', null)).toBe(true)
  })

  it('ignores the pane itself and closed panes', () => {
    expect(isClaudeSessionRunningElsewhere(stateWith({ bPty: 'pty-b' }), SESSION, PANE_B)).toBe(
      false
    )
    expect(isClaudeSessionRunningElsewhere(stateWith(), SESSION, PANE_A)).toBe(false)
  })

  it('lets the first of two panes waiting for the same restart go, then stops the second', () => {
    const state = stateWith({ bPty: 'pty-b', pending: { 'pty-b': 'claude' } })
    expect(isClaudeSessionRunningElsewhere(state, SESSION, PANE_A, 1000)).toBe(false)
    noteClaudeResumeLaunch(SESSION, PANE_A, 1000)
    expect(isClaudeSessionRunningElsewhere(stateWith(), SESSION, PANE_B, 2000)).toBe(true)
  })

  it('blocks restart while a different tab is restoring the same conversation', () => {
    const state = {
      ...stateWith(),
      pendingStartupByTabId: {
        'tab-b': {
          command: 'claude',
          launchAgent: 'claude',
          resumeProviderSession: { key: 'session_id', id: SESSION }
        }
      }
    } as Parameters<typeof isClaudeSessionRunningElsewhere>[0]
    expect(isClaudeSessionRunningElsewhere(state, SESSION, PANE_A)).toBe(true)
    expect(isClaudeSessionRunningElsewhere(state, SESSION, PANE_B)).toBe(false)
  })

  it('ignores a closed terminal with a leftover layout binding', () => {
    const state = { ...stateWith({ bPty: 'pty-b' }), ptyIdsByTabId: { 'tab-b': [] } }
    expect(isClaudeSessionRunningElsewhere(state, SESSION, PANE_A)).toBe(false)
  })

  it('blocks a duplicate Codex launch without blocking Claude on the same id', () => {
    noteClaudeResumeLaunch(SESSION, PANE_A, 1000, 'codex')
    expect(isClaudeSessionRunningElsewhere(stateWith(), SESSION, PANE_B, 2000, 'codex')).toBe(true)
    expect(isClaudeSessionRunningElsewhere(stateWith(), SESSION, PANE_B, 2000, 'claude')).toBe(
      false
    )
  })

  it('forgets a launch after a minute and allows the same pane again', () => {
    noteClaudeResumeLaunch(SESSION, PANE_A, 0)
    expect(isClaudeSessionRunningElsewhere(stateWith(), SESSION, PANE_A, 1000)).toBe(false)
    expect(isClaudeSessionRunningElsewhere(stateWith(), SESSION, PANE_B, 61_000)).toBe(false)
  })
})
