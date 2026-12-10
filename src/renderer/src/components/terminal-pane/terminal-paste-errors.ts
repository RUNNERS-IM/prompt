import { PROMPT_BLOCK_UPSTREAM_SERVICES } from '../../../../shared/prompt-upstream'
import type {
  TerminalPasteExecutionReason,
  TerminalPasteExecutionResult
} from './terminal-paste-model'

/**
 * 오류 칸에 띄울 글. 붙여넣기 전에 초점이 다른 칸으로 옮겨 가 아무것도 쓰지 않고 멈춘 것은 사람이 다른 곳을 누른
 * 것이라 고장이 아니다. Prompt 는 이때 빨간 오류 칸 · 「이슈 등록」을 띄우지 않는다(2026-12-10 m1-max-1 사용자:
 * 「이런 에러들 … 고쳐달라고」).
 */
export function terminalPasteErrorToShow(execution: TerminalPasteExecutionResult): string | null {
  if (
    PROMPT_BLOCK_UPSTREAM_SERVICES &&
    execution.status === 'cancelled' &&
    execution.reason === 'stale-target' &&
    execution.chunksWritten === 0
  ) {
    return null
  }
  return formatTerminalPasteExecutionError(execution.reason)
}

export function formatTerminalPasteExecutionError(
  reason: TerminalPasteExecutionReason | undefined
): string {
  if (reason === 'payload-too-large') {
    return 'Paste failed: clipboard text is too large for a safe terminal paste.'
  }
  if (reason === 'stale-target') {
    return 'Paste cancelled: terminal focus changed before paste started.'
  }
  if (reason === 'target-disconnected') {
    return 'Paste cancelled: terminal disconnected before paste completed.'
  }
  if (reason === 'pty-writer-unavailable') {
    return 'Paste failed: terminal is not ready for large paste.'
  }
  if (reason === 'operation-timeout') {
    return 'Paste cancelled: terminal did not accept paste before the safety timeout.'
  }
  return 'Paste failed.'
}
