import { describe, expect, it } from 'vitest'
import { claudeAccountMismatchPicker } from './claude-account-mismatch-screen'

const PICKER = [
  '  결과는 _docs/검수 에 적었습니다.',
  '▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔',
  '  This session belongs to another account',
  '  Started as    another account',
  '  Logged in as  support@runners.im',
  '  ❯ Exit Claude Code',
  '    Change login',
  '    Copy to support@runners.im and continue',
  '  enter to confirm · esc to exit'
]

describe('claudeAccountMismatchPicker', () => {
  it('reads the logged-in account and how far the copy option is from the cursor', () => {
    expect(claudeAccountMismatchPicker(PICKER)).toEqual({
      copyTo: 'support@runners.im',
      stepsToCopy: 2
    })
  })

  it('counts from wherever the cursor already is', () => {
    const moved = PICKER.map((line) =>
      line.includes('Exit Claude Code')
        ? '    Exit Claude Code'
        : line.includes('Change login')
          ? '  ❯ Change login'
          : line
    )
    expect(claudeAccountMismatchPicker(moved)?.stepsToCopy).toBe(1)
  })

  it('ignores the header once it has scrolled into older output', () => {
    const scrolled = [...PICKER.slice(0, 5), ...Array.from({ length: 20 }, (_, i) => `line ${i}`)]
    expect(claudeAccountMismatchPicker(scrolled)).toBeNull()
  })

  it('returns null for an ordinary prompt', () => {
    expect(claudeAccountMismatchPicker(['❯ ', '  ⏵⏵ auto mode on'])).toBeNull()
  })
})
