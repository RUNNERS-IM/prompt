// Prompt: 사람이 Prompt 창에서 그 터미널에 직접 친 키를 적어 둔다. prompt session send 가
// 사람이 입력칸에 쓰는 중인 글과 섞이지 않게, 보내기 전에 이 기록을 본다(2027-01-02).
import { isUntypedTerminalInput } from '../../../../shared/terminal-untyped-input'
import type { TerminalInputKind } from '../../../../shared/terminal-input-kind'

export type HumanTypingState = {
  /** 마지막으로 키를 친 때(performance.now()). */
  at: number
  /** 마지막 Enter · Ctrl+C 뒤에 친 글자가 있어 입력칸에 글이 남아 있을 수 있음. */
  draftPending: boolean
}

const humanTypingByPty = new Map<string, HumanTypingState>()

// 화살표 · Home 같은 키 묶음(ESC [ … 글자)은 글자로 치지 않는다.
// oxlint-disable-next-line no-control-regex -- 키 묶음은 ESC 로 시작한다.
const ESCAPE_SEQUENCE = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b[@-_]/g

function hasPrintable(text: string): boolean {
  // oxlint-disable-next-line no-control-regex -- 글자가 아닌 제어 문자를 빼고 본다.
  return /[^\u0000-\u001f\u007f]/.test(text.replace(ESCAPE_SEQUENCE, ''))
}

/** 이 입력 뒤에 입력칸에 글이 남는지. null 이면 이 입력만으로는 알 수 없다(앞 상태 그대로). */
export function draftPendingAfter(data: string): boolean | null {
  // Enter 는 글을 보내고, Ctrl+C 는 에이전트 입력칸을 비운다.
  const lastClear = Math.max(
    data.lastIndexOf('\r'),
    data.lastIndexOf('\n'),
    data.lastIndexOf('\u0003')
  )
  if (lastClear >= 0) {
    return hasPrintable(data.slice(lastClear + 1))
  }
  return hasPrintable(data) ? true : null
}

export function recordHumanTyping(
  ptyId: string,
  inputKind: TerminalInputKind,
  data: string,
  now: number = performance.now()
): void {
  if (inputKind !== 'driving' || data.length === 0 || isUntypedTerminalInput(data)) {
    return
  }
  const pending = draftPendingAfter(data)
  humanTypingByPty.set(ptyId, {
    at: now,
    draftPending: pending ?? humanTypingByPty.get(ptyId)?.draftPending ?? false
  })
}

export function getHumanTyping(ptyId: string): HumanTypingState | undefined {
  return humanTypingByPty.get(ptyId)
}

export function clearHumanTyping(ptyId: string): void {
  humanTypingByPty.delete(ptyId)
}
