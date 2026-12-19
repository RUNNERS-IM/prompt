import type { PersistedState } from '../../../shared/persisted-state-types'
import { PROMPT_FLOATING_WORKSPACE_OFF } from '../../../shared/prompt-upstream'

/** Bump when PROMPT_FORCED_DEFAULTS changes so every Mac applies the new list once more. */
export const PROMPT_DEFAULTS_VERSION = 5

type PromptSettings = PersistedState['settings'] & {
  promptDefaultsVersion?: number
}

// Prompt hides these Orca features (see prompt-hidden-settings.ts). New installs already get
// them off from default-global-settings.ts, but a Mac that ran Orca before reads the same
// settings folder and keeps the old values, so they are switched off once on first launch.
// The user can still turn a visible one back on afterwards; the version flag stops a re-run.
export const PROMPT_FORCED_DEFAULTS = {
  showMobileButton: false,
  showTasksButton: false,
  showAutomationsButton: false,
  showArtifactsButton: false,
  showSkillsButton: true,
  floatingTerminalEnabled: false,
  experimentalMobile: false,
  experimentalPet: false,
  experimentalConnectors: false,
  artifactSharingEnabled: false,
  agentSkillSharingEnabled: false,
  pluginSystemEnabled: false,
  pluginSystemDefaultedOn: true
} as const satisfies Partial<PromptSettings>

export function applyPromptDefaultsOnce(
  settings: PersistedState['settings'],
  markNeedsSave: () => void
): PersistedState['settings'] {
  const current: PromptSettings = settings
  if ((current.promptDefaultsVersion ?? 0) >= PROMPT_DEFAULTS_VERSION) {
    return settings
  }
  markNeedsSave()
  const next: PromptSettings = {
    ...current,
    ...PROMPT_FORCED_DEFAULTS,
    // Prompt only runs Claude Code; keep an explicit earlier choice.
    defaultTuiAgent: current.defaultTuiAgent ?? 'claude',
    // 계정이 어느 길로 바뀌어도 모든 Claude 세션이 따라가게 'restart' 로 맞춘다. 일하던 세션은 그 턴이 끝난 뒤 옮겨진다.
    // 'keep'(옮기지 않음)을 고른 사람은 그대로 둔다.
    claudeAccountSwitchRunningSessions:
      current.claudeAccountSwitchRunningSessions === 'keep' ? 'keep' : 'restart',
    promptDefaultsVersion: PROMPT_DEFAULTS_VERSION
  }
  return next
}

/** Prompt 는 떠 있는 작업 창을 쓰지 않는다(2026-12-19 사용자 1A): 이미 켜진 맥도 켤 때마다 끈다. 창 안 탭 자료는 그대로 둔다. */
export function forcePromptFloatingWorkspaceOff(
  settings: PersistedState['settings'],
  markNeedsSave: () => void,
  enabled: boolean = PROMPT_FLOATING_WORKSPACE_OFF
): PersistedState['settings'] {
  if (!enabled || settings.floatingTerminalEnabled !== true) {
    return settings
  }
  markNeedsSave()
  return { ...settings, floatingTerminalEnabled: false }
}
