// 대화 다시 열기가 실패한 까닭. 실패한 탭의 화면 끝 글과, 에이전트가 잠깐이라도 떴는지로 가른다.
// 화면에는 이 까닭을 실패 줄 옆에 붙여, 사용자가 「다시 시도」로 풀릴 일인지 알 수 있게 한다.

export const AGENT_RESUME_FAILURE_REASONS = [
  // 셸이 시작 명령을 실행하지 못했다(예: 「command not found: ^Uclaude」).
  'launch-command-error',
  // 에이전트가 이어 갈 대화 기록을 찾지 못했다.
  'conversation-missing',
  // 에이전트가 떴다가 바로 꺼졌다.
  'agent-exited',
  // 기다리는 시간 안에 에이전트가 뜨지 않았다.
  'did-not-start'
] as const

export type AgentResumeFailureReason = (typeof AGENT_RESUME_FAILURE_REASONS)[number]

const CONVERSATION_MISSING =
  /no conversation found|no (saved )?session found|conversation not found|session not found/i
const LAUNCH_COMMAND_ERROR =
  /command not found|no such file or directory|permission denied|parse error near|bad pattern|unmatched ["'`]/i

/** 화면 끝 몇 줄을 보고 까닭을 고른다. 글로 알 수 없으면 에이전트가 떴었는지로 정한다. */
export function classifyAgentResumeFailure(
  screenLines: readonly string[] | null,
  agentSeen: boolean
): AgentResumeFailureReason {
  const text = (screenLines ?? []).join('\n')
  if (CONVERSATION_MISSING.test(text)) {
    return 'conversation-missing'
  }
  if (LAUNCH_COMMAND_ERROR.test(text)) {
    return 'launch-command-error'
  }
  return agentSeen ? 'agent-exited' : 'did-not-start'
}

export function isAgentResumeFailureReason(value: unknown): value is AgentResumeFailureReason {
  return (
    typeof value === 'string' && (AGENT_RESUME_FAILURE_REASONS as readonly string[]).includes(value)
  )
}
