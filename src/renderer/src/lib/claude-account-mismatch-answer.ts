import { useAppStore } from '@/store'
import { callRuntimeRpc } from '@/runtime/runtime-rpc-client'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/runtime-client-target'
import { runtimeEnvironmentIdOrLocalUnlessTwin } from '@/lib/worktree-runtime-owner'
import { claudeAccountMismatchPicker } from '../../../shared/claude-account-mismatch-screen'
import type { RuntimeTerminalRead } from '../../../shared/runtime-types'
import { findActiveRuntimeTerminal } from './active-agent-note-target'
import { ORCA_DESKTOP_TERMINAL_CLIENT } from './active-agent-note-send-delivery'
import { ACTIVE_AGENT_SEND_RPC_TIMEOUT_MS } from './active-agent-terminal-send-readiness'
import type { ClaudeSessionMoveCandidate } from './claude-session-account-move'

const SCREEN_LINES = 30
const KEY_GAP_MS = 150
const DOWN = '\x1b[B'
const UP = '\x1b[A'

const pause = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

/**
 * 계정 확인 창(「This session belongs to another account」)에서 「Copy to <계정> and continue」를 고른다.
 * Why 화면을 다시 읽음: 그 사이 사용자가 직접 골랐으면 키를 보내지 않는다. 키는 한 번에 하나씩 보낸다(한 묶음이면 한 키로 읽힐 수 있다).
 * 고른 뒤 창이 사라졌으면 true.
 */
export async function chooseCopyInAccountMismatchPicker(
  pane: Omit<ClaudeSessionMoveCandidate, 'ptyId'>,
  copyTo: string
): Promise<boolean> {
  const runtimeTarget = runtimeTargetForOwnerEnvironment(
    runtimeEnvironmentIdOrLocalUnlessTwin(useAppStore.getState(), pane.worktreeId)
  )
  const terminal = await findActiveRuntimeTerminal(
    runtimeTarget,
    pane.worktreeId,
    { tabId: pane.tabId, leafId: pane.leafId },
    ACTIVE_AGENT_SEND_RPC_TIMEOUT_MS
  )
  if (!terminal) {
    return false
  }
  const readPicker = async () => {
    const { terminal: screen } = await callRuntimeRpc<{ terminal: RuntimeTerminalRead }>(
      runtimeTarget,
      'terminal.read',
      { terminal: terminal.handle, screen: true, limit: SCREEN_LINES },
      { timeoutMs: ACTIVE_AGENT_SEND_RPC_TIMEOUT_MS }
    )
    return claudeAccountMismatchPicker(screen.tail)
  }
  const send = (text: string | undefined, enter: boolean) =>
    callRuntimeRpc(
      runtimeTarget,
      'terminal.send',
      {
        terminal: terminal.handle,
        ...(text ? { text } : {}),
        ...(enter ? { enter: true } : {}),
        client: ORCA_DESKTOP_TERMINAL_CLIENT
      },
      { timeoutMs: ACTIVE_AGENT_SEND_RPC_TIMEOUT_MS }
    )
  const picker = await readPicker()
  if (!picker || picker.copyTo.toLowerCase() !== copyTo.toLowerCase()) {
    return false
  }
  for (let i = 0; i < Math.abs(picker.stepsToCopy); i++) {
    await send(picker.stepsToCopy > 0 ? DOWN : UP, false)
    await pause(KEY_GAP_MS)
  }
  // Enter 가 「Exit Claude Code」에 떨어지면 세션이 꺼진다. 커서가 「Copy to」 줄에 있을 때만 누른다.
  if ((await readPicker())?.stepsToCopy !== 0) {
    return false
  }
  await send(undefined, true)
  await pause(1_500)
  return (await readPicker()) === null
}
