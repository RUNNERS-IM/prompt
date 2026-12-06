import { describe, expect, it } from 'vitest'
import { judgeStartup } from './startup-verdict'

const pending = {
  commandName: 'codex',
  sentAt: 1000,
  startedAt: null,
  foreground: 'shell',
  outputSinceStart: [],
  userIntervened: false
} as const

describe('시작 실패 판정', () => {
  it.each([
    'zsh: command not found: codex',
    'bash: codex: command not found',
    'fish: Unknown command: codex',
    'sh: 1: codex: not found',
    "'codex' is not recognized as an internal or external command",
    "The term 'codex' is not recognized as the name of a cmdlet"
  ])('셸이 이번 명령을 찾지 못하면 즉시 실패로 기록한다 (%s)', (line) => {
    expect(judgeStartup({ ...pending, outputSinceStart: [line] }, 1200)).toEqual({
      kind: 'failed',
      reason: 'command-missing'
    })
  })

  it('다른 이름이나 이미 켜진 에이전트 출력은 실패로 보지 않는다', () => {
    expect(
      judgeStartup({ ...pending, outputSinceStart: ['zsh: command not found: codex-extra'] }, 1200)
    ).toEqual({ kind: 'watch' })
    expect(
      judgeStartup(
        {
          ...pending,
          foreground: 'agent',
          outputSinceStart: ['zsh: command not found: codex']
        },
        1200
      )
    ).toEqual({ kind: 'watch' })
  })

  it('시작 명령을 보낸 뒤 2분 동안 켜지지 않으면 실패로 기록한다', () => {
    expect(judgeStartup(pending, 120999)).toEqual({ kind: 'watch' })
    expect(judgeStartup(pending, 121000)).toEqual({
      kind: 'failed',
      reason: 'never-started'
    })
  })

  it('10초 안에 셸로 돌아오면 종료 코드를 확인한다', () => {
    const started = { ...pending, startedAt: 2000 }
    expect(judgeStartup({ ...started, exitCode: 0 }, 3000)).toEqual({ kind: 'complete' })
    const failed = { kind: 'failed', reason: 'exited-early' }
    expect(judgeStartup({ ...started, exitCode: 1 }, 3000)).toEqual(failed)
    expect(judgeStartup(started, 3000)).toEqual(failed)
    expect(judgeStartup(started, 12000)).toEqual({ kind: 'complete' })
  })

  it('사용자가 직접 입력한 뒤에는 판정을 취소한다', () => {
    expect(judgeStartup({ ...pending, userIntervened: true }, 121000)).toEqual({ kind: 'cancel' })
  })
})
