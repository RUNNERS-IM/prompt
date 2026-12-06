import { describe, expect, it } from 'vitest'
import { parseLaunchFailureSince } from './prompt-session-launch-failures'

const now = Date.UTC(2026, 11, 4, 12)

describe('시작 실패 기록 기간', () => {
  it('기간을 생략하면 최근 30일을 읽는다', () => {
    expect(parseLaunchFailureSince(undefined, now)).toBe(Date.UTC(2026, 10, 4, 12))
  })

  it('분과 날짜를 고를 수 있고 기록 기간인 30일까지만 읽는다', () => {
    expect(parseLaunchFailureSince('30m', now)).toBe(Date.UTC(2026, 11, 4, 11, 30))
    expect(parseLaunchFailureSince('7d', now)).toBe(Date.UTC(2026, 10, 27, 12))
    expect(parseLaunchFailureSince('9w', now)).toBe(Date.UTC(2026, 10, 4, 12))
  })

  it.each([true, '', '-7d', '0h', '오전', '9007199254740991h'])(
    '기간이 잘못되면 오류를 돌려준다 (%s)',
    (raw) => {
      expect(() => parseLaunchFailureSince(raw, now)).toThrow(/--since/)
    }
  )
})
