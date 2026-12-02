import { agentRetryableFailureKind } from './agent-main-agent-verdict'
import type { AgentStatusEntry } from './agent-status-types'

type Status = Pick<
  AgentStatusEntry,
  'state' | 'interactivePrompt' | 'toolName' | 'mainAgent' | 'interrupted'
>

export function isClaudeWaitingForUser(row: Status | null | undefined): boolean {
  return Boolean(
    row &&
    (row.state === 'blocked' ||
      (row.state === 'waiting' && (row.interactivePrompt || row.toolName === 'AskUserQuestion'))) &&
    agentRetryableFailureKind(row) !== 'usage-limit'
  )
}
