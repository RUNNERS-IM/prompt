import { afterEach, describe, expect, it } from 'vitest'
import { clearHumanTyping, recordHumanTyping } from '../../../../ipc/pty/delivery/human-typing'
import {
  HUMAN_DRAFT_MAX_AGE_MS,
  HUMAN_TYPING_RECENT_MS,
  isHumanComposing,
  promptLineHasText
} from './terminal-human-typing-guard'

afterEach(() => clearHumanTyping('p1'))

const screen = (prompt: string) => async () => ({
  tail: ['⏺ 끝났습니다.', '─────', prompt, '─────']
})

describe('promptLineHasText', () => {
  it('Claude · Codex 입력칸 줄을 읽는다', () => {
    expect(promptLineHasText(['❯ '])).toBe(false)
    expect(promptLineHasText(['❯ 어느회사 끝남'])).toBe(true)
    expect(promptLineHasText(['› 고쳐 줘'])).toBe(true)
    expect(promptLineHasText(['$ ls'])).toBeNull()
  })
})

describe('isHumanComposing', () => {
  it('사람이 키를 친 적 없으면 막지 않는다', async () => {
    expect(
      await isHumanComposing({ handle: 'h', ptyId: 'p1', readScreen: screen('❯ 예시'), now: 10 })
    ).toBe(false)
  })
  it('방금 키를 쳤으면 막는다', async () => {
    recordHumanTyping('p1', 'driving', '\r', 1000)
    expect(
      await isHumanComposing({
        handle: 'h',
        ptyId: 'p1',
        readScreen: screen('❯ '),
        now: 1000 + HUMAN_TYPING_RECENT_MS - 1
      })
    ).toBe(true)
  })
  it('치다 만 글이 입력칸에 남아 있으면 막는다', async () => {
    recordHumanTyping('p1', 'driving', '어느회사', 1000)
    const now = 1000 + 60_000
    expect(
      await isHumanComposing({ handle: 'h', ptyId: 'p1', readScreen: screen('❯ 어느회사'), now })
    ).toBe(true)
    expect(
      await isHumanComposing({ handle: 'h', ptyId: 'p1', readScreen: screen('❯ '), now })
    ).toBe(false)
  })
  it('Enter 로 보낸 뒤 남은 예시 글은 막지 않는다', async () => {
    recordHumanTyping('p1', 'driving', '보냄\r', 1000)
    expect(
      await isHumanComposing({
        handle: 'h',
        ptyId: 'p1',
        readScreen: screen('❯ Try "fix"'),
        now: 61_000
      })
    ).toBe(false)
  })
  it('30분 넘게 손대지 않은 글은 막지 않는다', async () => {
    recordHumanTyping('p1', 'driving', '치다 맒', 0)
    expect(
      await isHumanComposing({
        handle: 'h',
        ptyId: 'p1',
        readScreen: screen('❯ 치다 맒'),
        now: HUMAN_DRAFT_MAX_AGE_MS + 1
      })
    ).toBe(false)
  })
  it('화면을 못 읽으면 막지 않는다', async () => {
    recordHumanTyping('p1', 'driving', '글', 0)
    const readScreen = async () => {
      throw new Error('gone')
    }
    expect(await isHumanComposing({ handle: 'h', ptyId: 'p1', readScreen, now: 60_000 })).toBe(
      false
    )
  })
})
