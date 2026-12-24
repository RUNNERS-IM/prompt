import { AgentStateDot } from '@/components/AgentStateDot'
import { PROMPT_BLOCK_UPSTREAM_SERVICES } from '../../../../shared/prompt-upstream'
import { AgentIcon } from '@/lib/agent-catalog'
import { cn } from '@/lib/utils'
import type { TerminalTab } from '../../../../shared/terminal-tab-types'
import type { TerminalAgent } from '../../../../shared/terminal-agent'
import { FilledBellIcon } from '../sidebar/WorktreeCardHelpers'
import { ShellIcon } from './shell-icons'
import {
  terminalTabActivityToAgentDotState,
  type TerminalTabActivityStatus
} from './terminal-tab-activity-status'
import { translate } from '@/i18n/i18n'

type TerminalTabLeadingIconProps = {
  agent: TerminalAgent | null
  activityStatus: TerminalTabActivityStatus
  shell: TerminalTab['shellOverride']
  showUnreadActivity: boolean
  isActive: boolean
  /** Program-reported 0–100 for the tab's live work; fills the state ring. */
  progress?: number
}

type TerminalTabAgentIdentityIconProps = {
  agent: TerminalAgent
  isActive: boolean
  className?: string
}

function TerminalTabAgentIdentityIcon({
  agent,
  isActive,
  className
}: TerminalTabAgentIdentityIconProps): React.JSX.Element {
  return (
    <span
      className={cn('inline-flex', !isActive && 'opacity-70', className)}
      data-agent-icon={agent}
      aria-hidden
    >
      <AgentIcon agent={agent} size={12} />
    </span>
  )
}

export function TerminalTabLeadingIcon({
  agent,
  activityStatus,
  shell,
  showUnreadActivity,
  isActive,
  progress
}: TerminalTabLeadingIconProps): React.JSX.Element {
  if (showUnreadActivity) {
    return (
      <span
        data-testid="tab-activity-bell"
        aria-label={translate(
          'auto.components.tab.bar.TerminalTabLeadingIcon.7ab2964bea',
          'Unread agent completion'
        )}
        className="mr-1 inline-flex shrink-0 items-center gap-1"
      >
        {PROMPT_BLOCK_UPSTREAM_SERVICES ? (
          // Prompt: 종 대신 작은 노란 점(2026-12-10 사용자 답 「머리줄 2」 3A).
          <span className="size-1.5 rounded-full bg-amber-500" />
        ) : (
          <FilledBellIcon className="size-3 text-amber-500 drop-shadow-sm" />
        )}
        {agent ? <TerminalTabAgentIdentityIcon agent={agent} isActive={isActive} /> : null}
      </span>
    )
  }

  // Share activity mapping with recent-tab badges; idle states retain agent/shell identity.
  const dotState = terminalTabActivityToAgentDotState(activityStatus)
  // Prompt: 탭 앞 아이콘은 에이전트 로고 하나, 일하는 중이면 로고가 돈다. 답을 기다림 · 실패처럼 사람이 봐야 하는
  // 상태만 지금처럼 상태 표시를 같이 둔다(2026-12-24 사용자 답 「창 전체 새 설계」 2A).
  if (
    PROMPT_BLOCK_UPSTREAM_SERVICES &&
    agent &&
    dotState &&
    dotState !== 'permission' &&
    dotState !== 'failed'
  ) {
    const spinning = dotState === 'working' || dotState === 'monitoring'
    return (
      <span
        data-testid="tab-agent-activity-indicator"
        data-agent-activity-status={activityStatus}
        className="mr-1 inline-flex shrink-0 items-center"
      >
        <TerminalTabAgentIdentityIcon
          agent={agent}
          isActive={isActive}
          className={spinning ? 'animate-spin [animation-duration:2.4s]' : undefined}
        />
      </span>
    )
  }
  if (dotState) {
    return (
      <span
        data-testid="tab-agent-activity-indicator"
        data-agent-activity-status={activityStatus}
        className="mr-1 inline-flex shrink-0 items-center gap-1"
      >
        {/* Why: the state glyph is self-describing and the tab title already has a tooltip; hover here stays quiet. */}
        <AgentStateDot state={dotState} size="md" title={null} progress={progress} />
        {/* Keep agent identity beside activity so parallel tabs remain distinguishable. */}
        {agent ? <TerminalTabAgentIdentityIcon agent={agent} isActive={isActive} /> : null}
      </span>
    )
  }

  if (agent) {
    return (
      <TerminalTabAgentIdentityIcon agent={agent} isActive={isActive} className="mr-1 shrink-0" />
    )
  }

  return (
    <span
      className={`mr-1 inline-flex shrink-0 ${isActive ? '' : 'opacity-70'}`}
      data-shell-icon={shell ?? 'generic'}
      aria-hidden
    >
      <ShellIcon shell={shell} size={12} />
    </span>
  )
}
