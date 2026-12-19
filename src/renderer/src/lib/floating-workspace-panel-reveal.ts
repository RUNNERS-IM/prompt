import type { AppState } from '@/store/types'
import { selectFloatingWorkspacePanelVisible } from '@/store/floating-workspace-panel-selector'
import { TOGGLE_FLOATING_TERMINAL_EVENT } from './floating-terminal'
import { PROMPT_FLOATING_WORKSPACE_OFF } from '../../../shared/prompt-upstream'

function toggleFloatingWorkspacePanel(): void {
  window.dispatchEvent(new Event(TOGGLE_FLOATING_TERMINAL_EVENT))
}

// Enable before toggling: floating tabs outlive feature disable and would otherwise reveal silently into nothing.
// Why enable first: floating tabs outlive a feature disable, and the panel ignores the toggle
// while disabled, so a live floating agent row would otherwise be a silent no-op.
export function revealFloatingWorkspacePanel(
  state: Pick<AppState, 'settings' | 'updateSettings' | 'floatingWorkspacePanelOpen'>
): void {
  // Why: host reveals can beat settings hydration; enabling then would overwrite a saved `false`.
  // Prompt 는 떠 있는 작업 창을 쓰지 않는다(2026-12-19 사용자 1A): 켜지도 열지도 않는다.
  if (!state.settings || PROMPT_FLOATING_WORKSPACE_OFF) {
    return
  }
  if (state.settings.floatingTerminalEnabled === true) {
    if (!selectFloatingWorkspacePanelVisible(state)) {
      toggleFloatingWorkspacePanel()
    }
    return
  }
  // Enabling shows a panel that was left open; only a closed one still needs the toggle.
  const wasOpen = state.floatingWorkspacePanelOpen
  void state.updateSettings({ floatingTerminalEnabled: true }).then(() => {
    if (!wasOpen) {
      // Why deferred a frame: the panel only honors the toggle once the enabled flag has reached React.
      requestAnimationFrame(toggleFloatingWorkspacePanel)
    }
  })
}
