import { expect, it } from 'vitest'
import { compactSkipReason } from '../../cli/handlers/prompt-session-compact'
import { HeadlessEmulator } from '../daemon/headless-emulator'
import {
  projectTerminalTailLines,
  projectTerminalVisibleLines
} from './orca-runtime-terminal-projection'

const frame = '─'.repeat(108)
const title = `${'─'.repeat(84)} [SAJUMAP] 결과 페이지 ─`
const gray = '\x1b[38;2;153;153;153m'
const prefix = `${gray}❯\u00a0\x1b[0m`
const text = '44-11 · 48-10 · 49-14 운영 화면 다시 찍어 확인해줘'
const suggestion = '운영 화면 다시 찍어 확인해줘'
it.each([
  ['회색 추천', gray + text, null],
  ['회색 반전', `\x1b[7m4\x1b[27m${gray}${text.slice(1)}`, null],
  ['회색 뒤 기본색', `${gray + text}\x1b[39m가`, 'draft'],
  ['커서 이동', gray + text, 'draft', 4],
  ['흐린 추천', `\x1b[2m${suggestion}`, null],
  ['반전 커서', '\x1b[7m운\x1b[27;2m영 화면 다시 찍어 확인해줘', null],
  ['직접 입력', suggestion, 'draft'],
  ['추천 위 입력', '운\x1b[2m영 화면', 'draft'],
  ['선택 창', '1. Yes', 'draft'],
  ['여러 줄 입력', '\x1b[2m추천\x1b[0m\r\n  직접 입력', 'draft']
])('%s', async (_, content, expected, column = 3) => {
  const emulator = new HeadlessEmulator({ cols: 108, rows: 8 })
  try {
    await emulator.write(
      `${title}\r\n${prefix}${content}\x1b[0m\r\n${frame}\x1b[2;${column}H\x1b[?25h`
    )
    for (const view of [
      projectTerminalTailLines(emulator, 14),
      projectTerminalVisibleLines(emulator)
    ]) {
      expect(compactSkipReason({ tail: view.lines, draft: view.draft }, null, 0, 0)).toBe(expected)
    }
  } finally {
    emulator.dispose()
  }
})

it.each([
  ['앞 제목 가로줄 회색 추천', gray + suggestion, null],
  ['앞 제목 가로줄 직접 입력', suggestion, 'draft']
])('%s', async (_, content, expected) => {
  const emulator = new HeadlessEmulator({ cols: 108, rows: 8 })
  try {
    await emulator.write(
      `─ 관리: LIVE — 배포 성공 ─\r\n${prefix}${content}\x1b[0m\r\n${frame}\x1b[2;3H\x1b[?25h`
    )
    const view = projectTerminalTailLines(emulator, 14)
    expect(compactSkipReason({ tail: view.lines, draft: view.draft }, null, 0, 0)).toBe(expected)
  } finally {
    emulator.dispose()
  }
})
