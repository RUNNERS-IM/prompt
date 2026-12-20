// 다른 계정에서 시작한 대화를 이어 열면 Claude 가 화면 아래에 띄우는 고르기 창.
//   This session belongs to another account
//   Started as    another account
//   Logged in as  support@runners.im
//   ❯ Exit Claude Code
//     Change login
//     Copy to support@runners.im and continue
// 이 창은 훅을 보내지 않아 세션이 '일하는 중'으로 남는다. 다시 열어도 같은 창이 또 뜬다(2026-12-14 m1-max-1).
const HEADER = /This session belongs to another account/i
const COPY_OPTION = /Copy to (\S+@\S+?) and continue/i
const OPTION = /Exit Claude Code|Change login|Copy to \S+ and continue/i
const SELECTED = /^\s*[❯›>]/

// 창은 화면 맨 아래에 그려진다. 그 위 줄은 지난 기록이다.
const BOTTOM_REGION_LINES = 14

export type ClaudeAccountMismatchPicker = {
  /** 「Copy to … and continue」에 적힌, 지금 로그인한 계정. */
  copyTo: string
  /** 지금 고른 줄에서 「Copy to」 줄까지 아래로 몇 칸인지. 위에 있으면 음수다. */
  stepsToCopy: number
}

/** 화면 아래에 계정 확인 창이 떠 있으면 그 내용을, 아니면 null. */
export function claudeAccountMismatchPicker(
  lines: readonly string[]
): ClaudeAccountMismatchPicker | null {
  const region = lines.filter((line) => line.trim() !== '').slice(-BOTTOM_REGION_LINES)
  const header = region.findIndex((line) => HEADER.test(line))
  if (header === -1) {
    return null
  }
  const options = region.slice(header + 1).filter((line) => OPTION.test(line))
  const copyIndex = options.findIndex((line) => COPY_OPTION.test(line))
  const selectedIndex = options.findIndex((line) => SELECTED.test(line))
  if (copyIndex === -1 || selectedIndex === -1) {
    return null
  }
  const copyTo = COPY_OPTION.exec(options[copyIndex])![1]
  return { copyTo, stepsToCopy: copyIndex - selectedIndex }
}

// 「Copy to … and continue」를 고르면 Claude 가 한 번 더 묻는 확인 창(2026-12-20 m1-max-1 Claude Code 2.1.353).
//   Copy this session to support@runners.im?
//   Continuing this conversation in a new account shares its history, …
//   ❯ Go Back            ← 처음 고른 줄. 잠깐 지나야 고를 수 있다.
//     Continue
// 줄 차례는 화면을 읽어 정하고, 커서 표시(❯)가 없으면 모양을 모르는 것으로 보고 손대지 않는다.
const COPY_CONFIRM_HEADER = /Copy this session to (\S+@\S+?)\?/i
const CONFIRM_OPTION = /^\s*(?:[❯›>]\s*)?(?:\d+\.\s*)?(Continue|Go Back)\s*$/i

export type ClaudeAccountCopyConfirm = {
  /** 대화를 옮겨 갈 계정(지금 로그인한 계정). */
  copyTo: string
  /** 지금 고른 줄에서 「Continue」 줄까지 아래로 몇 칸인지. 위에 있으면 음수다. */
  stepsToContinue: number
}

/** 화면 아래에 「Copy this session to …?」 확인 창이 떠 있으면 그 내용을, 아니면 null. */
export function claudeAccountCopyConfirm(
  lines: readonly string[]
): ClaudeAccountCopyConfirm | null {
  const region = lines.filter((line) => line.trim() !== '').slice(-BOTTOM_REGION_LINES)
  const header = region.findIndex((line) => COPY_CONFIRM_HEADER.test(line))
  if (header === -1) {
    return null
  }
  const options = region.slice(header + 1).filter((line) => CONFIRM_OPTION.test(line))
  const continueIndex = options.findIndex((line) => /Continue\s*$/i.test(line))
  const selectedIndex = options.findIndex((line) => SELECTED.test(line))
  if (continueIndex === -1 || selectedIndex === -1) {
    return null
  }
  const copyTo = COPY_CONFIRM_HEADER.exec(region[header])![1]
  return { copyTo, stepsToContinue: continueIndex - selectedIndex }
}
