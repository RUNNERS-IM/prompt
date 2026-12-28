import { expect, it, vi } from 'vitest'
import { applyAllAgentsPermission, resolveAgentPermission } from './tui-agent-permission-choice'

vi.mock('./prompt-upstream', () => ({ PROMPT_CLAUDE_USES_GLOBAL_PERMISSION: true }))

it('예전 Claude 예외를 무시하고 다른 도구의 권한은 유지한다', () => {
  const saved = {
    agentPermissionDefault: 'ask',
    agentPermissionOverrides: { claude: 'full-access', codex: 'own' }
  } as const
  expect(resolveAgentPermission('claude', saved)).toEqual({ source: 'all', choice: 'ask' })
  const changed = applyAllAgentsPermission(saved, 'accept-edits')
  expect(changed.agentPermissionOverrides).toEqual({ codex: 'own' })
  expect(resolveAgentPermission('claude', changed).choice).toBe('accept-edits')
  expect(saved.agentPermissionOverrides.claude).toBe('full-access')
})
