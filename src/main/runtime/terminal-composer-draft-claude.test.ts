import { expect, it } from 'vitest'
import { compactSkipReason } from '../../cli/handlers/prompt-session-compact'
import { HeadlessEmulator } from '../daemon/headless-emulator'
import {
  projectTerminalTailLines,
  projectTerminalVisibleLines
} from './orca-runtime-terminal-projection'

const frame = '─'.repeat(40)
const suggestion = '운영 화면 다시 찍어 확인해줘'
it.each([
  ['흐린 추천', `\x1b[2m${suggestion}`, null],
  ['반전 커서', '\x1b[7m운\x1b[27;2m영 화면 다시 찍어 확인해줘', null],
  ['직접 입력', suggestion, 'draft'],
  ['추천 위 입력', '운\x1b[2m영 화면', 'draft'],
  ['선택 창', '1. Yes', 'draft'],
  ['여러 줄 입력', '\x1b[2m추천\x1b[0m\r\n  직접 입력', 'draft']
])('%s', async (_, content, expected) => {
  const emulator = new HeadlessEmulator({ cols: 40, rows: 8 })
  try {
    await emulator.write(`\x1b[?25l${frame}\r\n❯ ${content}\x1b[0m\r\n${frame}`)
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
