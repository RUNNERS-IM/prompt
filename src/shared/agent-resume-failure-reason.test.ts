import { describe, expect, it } from 'vitest'
import { classifyAgentResumeFailure } from './agent-resume-failure-reason'

describe('classifyAgentResumeFailure', () => {
  it('names a launch script the shell could not run', () => {
    expect(
      classifyAgentResumeFailure(
        ['/var/folders/x/T/prompt-launch-1.sh:2: command not found: \u0015claude'],
        false
      )
    ).toBe('launch-command-error')
  })

  it('names a conversation the agent could not find, even after it started', () => {
    expect(classifyAgentResumeFailure(['No conversation found with session ID: abc'], true)).toBe(
      'conversation-missing'
    )
  })

  it('falls back to whether the agent appeared', () => {
    expect(classifyAgentResumeFailure(['runners@mac sense %'], true)).toBe('agent-exited')
    expect(classifyAgentResumeFailure(null, false)).toBe('did-not-start')
  })
})
