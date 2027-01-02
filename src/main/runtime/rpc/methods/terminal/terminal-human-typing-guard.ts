// Prompt: prompt session send 가 사람이 입력칸에 쓰는 중인 글에 끼어들지 않게 막는다(2027-01-02).
// 막으면 글을 한 글자도 쓰지 않고 terminal_user_typing 으로 끝나며, 명령 쪽이 기다렸다 다시 보낸다.
import { getHumanTyping } from '../../../../ipc/pty/delivery/human-typing'
import type { RuntimeTerminalRead } from '../../../../../shared/runtime-terminal-contracts'

/** 이 안에 사람이 키를 쳤으면 입력칸을 읽지 않고 쓰는 중으로 본다. */
export const HUMAN_TYPING_RECENT_MS = 3_000
/** 이보다 오래전에 치다 만 글은 사람이 떠난 것으로 보고 막지 않는다. */
export const HUMAN_DRAFT_MAX_AGE_MS = 30 * 60_000

export const TERMINAL_USER_TYPING_CODE = 'terminal_user_typing'

// Claude 입력칸은 「❯ 」, Codex 는 「› 」로 시작한다.
const PROMPT_LINE = /^\s*[\u276f\u203a](.*)$/

/** 화면 끝쪽 입력칸 줄에 글이 있는지. 입력칸이 안 보이면 null. */
export function promptLineHasText(tail: string[]): boolean | null {
  const lines = tail.slice(-14)
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const match = PROMPT_LINE.exec(lines[i].trimEnd())
    if (match) {
      return match[1].trim() !== ''
    }
  }
  return null
}

type ScreenReader = (handle: string) => Promise<Pick<RuntimeTerminalRead, 'tail' | 'draft'>>

export async function isHumanComposing(args: {
  handle: string
  ptyId: string
  readScreen: ScreenReader
  now?: number
}): Promise<boolean> {
  const typing = getHumanTyping(args.ptyId)
  if (!typing) {
    return false
  }
  const age = (args.now ?? performance.now()) - typing.at
  if (age < HUMAN_TYPING_RECENT_MS) {
    return true
  }
  if (!typing.draftPending || age > HUMAN_DRAFT_MAX_AGE_MS) {
    return false
  }
  try {
    const screen = await args.readScreen(args.handle)
    if (screen.draft && screen.draft.trim() !== '') {
      return true
    }
    return promptLineHasText(screen.tail) === true
  } catch {
    // 화면을 못 읽으면 지금처럼 보낸다. 막기만 하고 영영 못 보내는 일을 만들지 않는다.
    return false
  }
}

export function userTypingError(): Error {
  return new Error(TERMINAL_USER_TYPING_CODE)
}
