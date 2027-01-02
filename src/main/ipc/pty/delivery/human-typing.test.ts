import { afterEach, describe, expect, it } from 'vitest'
import {
  clearHumanTyping,
  draftPendingAfter,
  getHumanTyping,
  recordHumanTyping
} from './human-typing'

afterEach(() => clearHumanTyping('p1'))

describe('draftPendingAfter', () => {
  it('글자를 치면 입력칸에 글이 남는다', () => {
    expect(draftPendingAfter('안녕')).toBe(true)
  })
  it('Enter 나 Ctrl+C 뒤에 글자가 없으면 비었다', () => {
    expect(draftPendingAfter('보내기\r')).toBe(false)
    expect(draftPendingAfter('\u0003')).toBe(false)
  })
  it('Enter 뒤에 다시 친 글자가 있으면 남는다', () => {
    expect(draftPendingAfter('하나\r둘')).toBe(true)
  })
  it('화살표 · 지우기만 치면 알 수 없다', () => {
    expect(draftPendingAfter('\u001b[A')).toBeNull()
    expect(draftPendingAfter('\u007f')).toBeNull()
  })
  it('붙여 넣은 글은 남는다', () => {
    expect(draftPendingAfter('\u001b[200~긴 글\u001b[201~')).toBe(true)
  })
})

describe('recordHumanTyping', () => {
  it('사람이 친 키만 적는다', () => {
    recordHumanTyping('p1', 'orchestration', '글', 1)
    recordHumanTyping('p1', 'driving', '\u001b[I', 2)
    expect(getHumanTyping('p1')).toBeUndefined()
    recordHumanTyping('p1', 'driving', '글', 3)
    expect(getHumanTyping('p1')).toEqual({ at: 3, draftPending: true })
  })
  it('화살표는 앞의 글 남음 상태를 지킨다', () => {
    recordHumanTyping('p1', 'driving', '글', 1)
    recordHumanTyping('p1', 'driving', '\u001b[D', 2)
    expect(getHumanTyping('p1')).toEqual({ at: 2, draftPending: true })
    recordHumanTyping('p1', 'driving', '\r', 3)
    expect(getHumanTyping('p1')).toEqual({ at: 3, draftPending: false })
  })
})
