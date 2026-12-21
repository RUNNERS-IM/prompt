import { describe, expect, it } from 'vitest'
import { parseClaudeOAuthCredentialsJson } from './claude-oauth-credentials'

const read = (oauth: Record<string, unknown>) =>
  parseClaudeOAuthCredentialsJson(JSON.stringify({ claudeAiOauth: oauth }), 'credentials-file')

describe('Claude plan from the saved login', () => {
  it('refines Max with the tier multiplier', () => {
    expect(
      read({ accessToken: 't', subscriptionType: 'max', rateLimitTier: 'default_claude_max_20x' })
        .planType
    ).toBe('max_20x')
  })

  it('keeps other plans as Claude Code wrote them', () => {
    expect(read({ accessToken: 't', subscriptionType: 'pro' }).planType).toBe('pro')
  })

  it('leaves the plan out when none was written, without touching the token', () => {
    const result = read({ accessToken: 't', subscriptionType: 42 })
    expect(result.planType).toBeUndefined()
    expect(result.token).toBe('t')
  })
})
