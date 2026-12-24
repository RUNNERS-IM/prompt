import type { DashboardAgentRow as DashboardAgentRowData } from '@/components/dashboard/useDashboardData'
import { agentStateLabel, type AgentDotState } from '@/components/AgentStateDot'
import { formatAgentTypeLabel } from '@/lib/agent-status'
import { agentRowToolInput, formatAgentToolPreview } from '@/lib/agent-row-tool-preview'
import { translate } from '@/i18n/i18n'
import { agentStatusEvidenceObservedAt } from '../../../../shared/agent-status-freshness'
import { promptSessionIconKind } from './PromptSessionStateIcon'

/** What the tool is doing, in plain words ("Running a command"), keyed by the tool name reported by the agent. */
function toolActivityLabel(toolName: string): string {
  switch (toolName) {
    case 'exec_command':
    case 'shell':
    case 'shell_command':
    case 'Bash':
    case 'BashOutput':
    case 'KillShell':
      return translate('prompt.sessionRow.tool.command', 'Running a command')
    case 'read_file':
    case 'view_image':
    case 'Read':
    case 'NotebookRead':
      return translate('prompt.sessionRow.tool.read', 'Reading a file')
    case 'apply_patch':
    case 'Edit':
    case 'MultiEdit':
    case 'Write':
    case 'NotebookEdit':
      return translate('prompt.sessionRow.tool.edit', 'Editing a file')
    case 'list_dir':
    case 'grep_files':
    case 'Grep':
    case 'Glob':
    case 'LS':
      return translate('prompt.sessionRow.tool.search', 'Searching files')
    case 'web_search':
    case 'WebFetch':
    case 'WebSearch':
      return translate('prompt.sessionRow.tool.web', 'Looking on the web')
    case 'Task':
    case 'Agent':
      return translate('prompt.sessionRow.tool.helper', 'Handing work to a helper')
    case 'update_plan':
    case 'TodoWrite':
      return translate('prompt.sessionRow.tool.plan', 'Updating its plan')
    default:
      return translate('prompt.sessionRow.tool.other', 'Using {{tool}}', { tool: toolName })
  }
}

/**
 * A session that said it was working and then went quiet past the stale threshold (row state
 * "unverifiable"): name how long it has been silent and that it may be stuck, since silence alone
 * cannot tell a hung session from one running a long command.
 */
export function promptNoUpdateLine(
  entry: Parameters<typeof agentStatusEvidenceObservedAt>[0],
  now: number
): string {
  const minutes = Math.max(0, Math.floor((now - agentStatusEvidenceObservedAt(entry)) / 60_000))
  if (minutes < 60) {
    return translate(
      'prompt.sessionRow.noUpdateMinutes',
      'No update for {{count}} min · may be stuck',
      {
        count: minutes
      }
    )
  }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return translate(
      'prompt.sessionRow.noUpdateHours',
      'No update for {{count}} h · may be stuck',
      {
        count: hours,
        defaultValue_one: 'No update for {{count}} h · may be stuck'
      }
    )
  }
  return translate('prompt.sessionRow.noUpdateDays', 'No update for {{count}} d · may be stuck', {
    count: Math.floor(hours / 24),
    defaultValue_one: 'No update for {{count}} d · may be stuck'
  })
}

/**
 * Prompt sidebar second line: what the session is doing now, in the UI language.
 * `secondary` is the row's existing status text (attention, verdict, stopping, tool, message…);
 * tool lines, the monitoring label and a finished turn are rewritten, anything else is kept.
 */
export function promptSessionStatusLine(
  agent: DashboardAgentRowData,
  dotState: AgentDotState,
  secondary: string,
  now: number = Date.now()
): string {
  if (agent.state === 'unverifiable') {
    return promptNoUpdateLine(agent.entry, now)
  }
  // Claude Code reports "dialog open" while its own picker (permission, plan, choice) is on screen.
  if (secondary.trim().toLowerCase() === 'dialog open') {
    return translate('prompt.sessionRow.dialogOpen', 'Waiting in a choice dialog')
  }
  const toolPreview = formatAgentToolPreview(agent.entry, agent.state)
  const toolName = agent.entry.toolName?.trim() ?? ''
  if (toolPreview && secondary === toolPreview && toolName) {
    const input = agentRowToolInput(agent.entry, agent.state)
    const activity = toolActivityLabel(toolName)
    return input ? `${activity} · ${input}` : activity
  }
  if (dotState === 'monitoring' && secondary === agentStateLabel('monitoring')) {
    return translate('prompt.sessionRow.monitoring', 'Watching background tasks')
  }
  const lastMessage = agent.entry.lastAssistantMessage?.trim() ?? ''
  const agentLabel = formatAgentTypeLabel(agent.agentType)
  const isPlainFallback = !secondary || secondary === lastMessage || secondary === agentLabel
  if (dotState === 'done' && isPlainFallback) {
    return translate('prompt.sessionRow.done', 'Done · waiting for you')
  }
  if (dotState === 'working' && (!secondary || secondary === agentLabel)) {
    return agentStateLabel('working')
  }
  return secondary === agentLabel ? '' : secondary
}

/**
 * Prompt 목록은 한 줄이다(2026-12-24 사용자 답 「창 전체 새 설계」 3A). 사람이 봐야 하는 상태(답을 기다림 · 실패 ·
 * 소식 없음)만 둘째 줄로 남기고, 「명령 실행 중 · …」 같은 하는 일 글은 이름 설명으로만 보인다.
 */
export function promptSessionAlertLine(
  agent: DashboardAgentRowData,
  dotState: AgentDotState,
  statusLine: string
): string {
  const kind = promptSessionIconKind(dotState)
  const alert = agent.state === 'unverifiable' || kind === 'attention' || kind === 'failed'
  return alert ? statusLine : ''
}
