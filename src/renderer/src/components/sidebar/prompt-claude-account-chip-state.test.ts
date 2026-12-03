import { describe, expect, it } from 'vitest'
import type { ProviderRateLimits } from '../../../../shared/rate-limit-types'
import { describeClaudeAccountChip } from './prompt-claude-account-chip-state'

function limits(
  percent: number | null,
  status: ProviderRateLimits['status'] = 'ok'
): ProviderRateLimits {
  return {
    provider: 'claude',
    weekly:
      percent === null
        ? null
        : {
            usedPercent: percent,
            windowMinutes: 10080,
            resetsAt: null,
            resetDescription: null
          },
    session: null,
    status,
    updatedAt: 0,
    error: null
  }
}

describe('Claude 계정 칩', () => {
  const base = { loaded: true, signedIn: true, expired: false, limits: limits(53) }

  it.each([
    ['normal', {}],
    ['limited', { limits: limits(100) }],
    ['expired', { expired: true }],
    ['expired', { expired: true, limits: limits(100) }],
    ['unknown', { limits: limits(null) }],
    ['unknown', { limits: limits(53, 'error') }],
    ['signed-out', { signedIn: false }]
  ] as const)('%s 상태를 고른다', (kind, change) => {
    expect(describeClaudeAccountChip({ ...base, ...change }).kind).toBe(kind)
  })

  it('읽기 전에는 로그인하지 않았다고 판단하지 않는다', () => {
    expect(
      describeClaudeAccountChip({ ...base, loaded: false, signedIn: false, limits: null }).kind
    ).toBe('unknown')
  })
})
