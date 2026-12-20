import { useAppStore } from '@/store'
import { callRuntimeRpc } from '@/runtime/runtime-rpc-client'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/runtime-client-target'
import { runtimeEnvironmentIdOrLocalUnlessTwin } from '@/lib/worktree-runtime-owner'
import {
  claudeAccountCopyConfirm,
  claudeAccountMismatchPicker
} from '../../../shared/claude-account-mismatch-screen'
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
  const readScreen = async () => {
    const { terminal: screen } = await callRuntimeRpc<{ terminal: RuntimeTerminalRead }>(
      runtimeTarget,
      'terminal.read',
      { terminal: terminal.handle, screen: true, limit: SCREEN_LINES },
      { timeoutMs: ACTIVE_AGENT_SEND_RPC_TIMEOUT_MS }
    )
    return screen.tail
  }
  const readPicker = async () => claudeAccountMismatchPicker(await readScreen())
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
  const sameAccount = (account: string) => account.toLowerCase() === copyTo.toLowerCase()
  const step = (steps: number) => send(steps > 0 ? DOWN : UP, false)

  // 앞서 「Copy to」를 고른 채 확인 창에서 멈춘 칸(resume 으로 연 칸 등)은 확인 창부터 답한다.
  const firstScreen = await readScreen()
  const waitingConfirm = claudeAccountCopyConfirm(firstScreen)
  if (waitingConfirm) {
    return sameAccount(waitingConfirm.copyTo) ? answerCopyConfirm(readScreen, step, send) : false
  }
  const picker = claudeAccountMismatchPicker(firstScreen)
  if (!picker || !sameAccount(picker.copyTo)) {
    return false
  }
  for (let i = 0; i < Math.abs(picker.stepsToCopy); i++) {
    await step(picker.stepsToCopy)
    await pause(KEY_GAP_MS)
  }
  // Enter 가 「Exit Claude Code」에 떨어지면 세션이 꺼진다. 커서가 「Copy to」 줄에 있을 때만 누른다.
  if ((await readPicker())?.stepsToCopy !== 0) {
    return false
  }
  await send(undefined, true)
  return answerCopyConfirm(readScreen, step, send)
}

// 확인 창은 잠깐 지나야 고를 수 있어 몇 번 다시 본다. 「Go Back」에 Enter 가 떨어지면 처음 창으로 돌아갈 뿐이다.
const CONFIRM_TRIES = 8
const CONFIRM_GAP_MS = 750

/**
 * 「Copy this session to …?」 확인 창이 뜨면 「Continue」로 옮겨 Enter 를 누른다.
 * 두 창이 모두 사라졌으면 true. 확인 창 모양을 모르면(커서 표시 없음) 키를 보내지 않고 false.
 */
async function answerCopyConfirm(
  readScreen: () => Promise<readonly string[]>,
  step: (steps: number) => Promise<unknown>,
  send: (text: string | undefined, enter: boolean) => Promise<unknown>
): Promise<boolean> {
  for (let attempt = 0; attempt < CONFIRM_TRIES; attempt++) {
    await pause(CONFIRM_GAP_MS)
    const lines = await readScreen()
    const confirm = claudeAccountCopyConfirm(lines)
    if (!confirm) {
      const stillHeld =
        claudeAccountMismatchPicker(lines) !== null ||
        lines.some((line) => /Copy this session to/i.test(line))
      if (!stillHeld) {
        return true
      }
      continue
    }
    if (confirm.stepsToContinue !== 0) {
      for (let i = 0; i < Math.abs(confirm.stepsToContinue); i++) {
        await step(confirm.stepsToContinue)
        await pause(KEY_GAP_MS)
      }
      continue
    }
    await send(undefined, true)
  }
  return false
}
