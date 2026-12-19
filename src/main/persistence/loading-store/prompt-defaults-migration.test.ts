import { describe, expect, it, vi } from 'vitest'
import type { PersistedState } from '../../../shared/persisted-state-types'
import {
  PROMPT_DEFAULTS_VERSION,
  PROMPT_FORCED_DEFAULTS,
  applyPromptDefaultsOnce,
  forcePromptFloatingWorkspaceOff
} from './prompt-defaults-migration'

type Settings = PersistedState['settings']

// SAFETY: partial settings fixtures; the migration only reads and writes the keys under test.
describe('applyPromptDefaultsOnce', () => {
  it('switches the hidden Orca features off once and picks Claude', () => {
    const markNeedsSave = vi.fn()
    const loaded = {
      showMobileButton: true,
      pluginSystemEnabled: true,
      experimentalPet: true,
      defaultTuiAgent: null,
      theme: 'light'
    } as unknown as Settings
    const result = applyPromptDefaultsOnce(loaded, markNeedsSave) as Settings & {
      promptDefaultsVersion?: number
    }
    expect(result).toMatchObject(PROMPT_FORCED_DEFAULTS)
    expect(result.defaultTuiAgent).toBe('claude')
    expect(result.theme).toBe('light')
    expect(result.promptDefaultsVersion).toBe(PROMPT_DEFAULTS_VERSION)
    expect(markNeedsSave).toHaveBeenCalledOnce()
  })

  it('keeps an agent the user already chose', () => {
    const result = applyPromptDefaultsOnce(
      { defaultTuiAgent: 'codex' } as unknown as Settings,
      () => {}
    )
    expect(result.defaultTuiAgent).toBe('codex')
  })

  it.each(['ask', 'limited'])(
    'moves every session on an account change unless the user opted out (%s)',
    (old) => {
      const asked = applyPromptDefaultsOnce(
        { claudeAccountSwitchRunningSessions: old } as unknown as Settings,
        () => {}
      )
      expect(asked.claudeAccountSwitchRunningSessions).toBe('restart')
      const kept = applyPromptDefaultsOnce(
        { claudeAccountSwitchRunningSessions: 'keep' } as unknown as Settings,
        () => {}
      )
      expect(kept.claudeAccountSwitchRunningSessions).toBe('keep')
    }
  )

  it('does not run again, so a later choice sticks', () => {
    const markNeedsSave = vi.fn()
    const loaded = {
      showMobileButton: true,
      promptDefaultsVersion: PROMPT_DEFAULTS_VERSION
    } as unknown as Settings
    expect(applyPromptDefaultsOnce(loaded, markNeedsSave)).toBe(loaded)
    expect(markNeedsSave).not.toHaveBeenCalled()
  })
})

describe('forcePromptFloatingWorkspaceOff', () => {
  it('turns a saved floating workspace off on every launch and keeps other keys', () => {
    const markNeedsSave = vi.fn()
    const loaded = {
      floatingTerminalEnabled: true,
      showMobileButton: true,
      promptDefaultsVersion: PROMPT_DEFAULTS_VERSION
    } as unknown as Settings
    const result = forcePromptFloatingWorkspaceOff(loaded, markNeedsSave, true)
    expect(result.floatingTerminalEnabled).toBe(false)
    expect(result.showMobileButton).toBe(true)
    expect(markNeedsSave).toHaveBeenCalledOnce()
  })

  it('leaves settings untouched when already off or outside Prompt', () => {
    const markNeedsSave = vi.fn()
    const off = { floatingTerminalEnabled: false } as unknown as Settings
    expect(forcePromptFloatingWorkspaceOff(off, markNeedsSave, true)).toBe(off)
    const on = { floatingTerminalEnabled: true } as unknown as Settings
    expect(forcePromptFloatingWorkspaceOff(on, markNeedsSave, false)).toBe(on)
    expect(markNeedsSave).not.toHaveBeenCalled()
  })
})
