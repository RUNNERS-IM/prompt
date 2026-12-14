import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../../shared/prompt-upstream', () => ({ PROMPT_BLOCK_UPSTREAM_SERVICES: true }))

const { terminalPasteErrorToShow } = await import('./terminal-paste-errors')

const base = { diagnostic: '', durationMs: 1 }

describe('Prompt: 붙여넣기 오류 칸', () => {
  it('쓰기 전에 초점이 바뀌어 멈춘 것은 오류 칸을 띄우지 않는다', () => {
    expect(
      terminalPasteErrorToShow({
        ...base,
        status: 'cancelled',
        chunksWritten: 0,
        reason: 'stale-target'
      })
    ).toBeNull()
  })

  it('일부를 쓴 뒤 초점이 바뀐 것은 그대로 알린다', () => {
    expect(
      terminalPasteErrorToShow({
        ...base,
        status: 'cancelled',
        chunksWritten: 2,
        reason: 'stale-target'
      })
    ).toBe('Paste cancelled: terminal focus changed before paste started.')
  })

  it('다른 실패는 그대로 알린다', () => {
    expect(
      terminalPasteErrorToShow({
        ...base,
        status: 'cancelled',
        chunksWritten: 0,
        reason: 'target-disconnected'
      })
    ).toBe('Paste cancelled: terminal disconnected before paste completed.')
  })
})
