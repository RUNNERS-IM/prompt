// 다시 열기에 실패한 탭의 화면 끝 줄 읽기와 실패 까닭 문구. claude-resume-failure.ts 에서 떼어 냈다.
import { translate } from '@/i18n/i18n'
import { callRuntimeRpc } from '@/runtime/runtime-rpc-client'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/runtime-client-target'
import { runtimeEnvironmentIdOrLocalUnlessTwin } from '@/lib/worktree-runtime-owner'
import { useAppStore } from '@/store'
import type { AgentResumeFailureReason } from '../../../shared/agent-resume-failure-reason'
import type { RuntimeTerminalRead } from '../../../shared/runtime-types'
import { findActiveRuntimeTerminal } from './active-agent-note-target'

const SCREEN_LINES = 12
const SCREEN_READ_TIMEOUT_MS = 3_000

function worktreeIdOfTab(tabId: string): string | undefined {
  for (const [worktreeId, tabs] of Object.entries(useAppStore.getState().tabsByWorktree)) {
    if (tabs.some((tab) => tab.id === tabId)) {
      return worktreeId
    }
  }
  return undefined
}

/** 실패한 탭 화면의 끝 몇 줄. 읽지 못하면 null 이고, 그때 까닭은 에이전트가 떴었는지로만 정한다. */
export async function readFailedPaneScreen(pane: {
  tabId: string
  leafId: string
}): Promise<string[] | null> {
  try {
    const worktreeId = worktreeIdOfTab(pane.tabId)
    if (!worktreeId) {
      return null
    }
    const runtimeTarget = runtimeTargetForOwnerEnvironment(
      runtimeEnvironmentIdOrLocalUnlessTwin(useAppStore.getState(), worktreeId)
    )
    const terminal = await findActiveRuntimeTerminal(
      runtimeTarget,
      worktreeId,
      { tabId: pane.tabId, leafId: pane.leafId },
      SCREEN_READ_TIMEOUT_MS
    )
    if (!terminal) {
      return null
    }
    const { terminal: screen } = await callRuntimeRpc<{ terminal: RuntimeTerminalRead }>(
      runtimeTarget,
      'terminal.read',
      { terminal: terminal.handle, screen: true, limit: SCREEN_LINES },
      { timeoutMs: SCREEN_READ_TIMEOUT_MS }
    )
    return screen.tail
  } catch {
    return null
  }
}

export function claudeResumeFailureReasonLabel(reason: AgentResumeFailureReason): string {
  switch (reason) {
    case 'launch-command-error':
      return translate(
        'prompt.sessionRow.resumeFailedReason.launchCommandError',
        'Launch command failed'
      )
    case 'conversation-missing':
      return translate(
        'prompt.sessionRow.resumeFailedReason.conversationMissing',
        'Conversation not found'
      )
    case 'agent-exited':
      return translate(
        'prompt.sessionRow.resumeFailedReason.agentExited',
        'Quit right after starting'
      )
    case 'did-not-start':
      return translate(
        'prompt.sessionRow.resumeFailedReason.didNotStart',
        "Didn't start within 45 seconds"
      )
  }
}
