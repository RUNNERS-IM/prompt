import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { TerminalTabActivityStatus } from './terminal-tab-activity-status'

vi.mock('../../../../shared/prompt-upstream', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  PROMPT_BLOCK_UPSTREAM_SERVICES: true
}))

const { TooltipProvider } = await import('@/components/ui/tooltip')
const { TerminalTabLeadingIcon } = await import('./TerminalTabLeadingIcon')

function renderStatus(status: TerminalTabActivityStatus): string {
  return renderToStaticMarkup(
    <TooltipProvider>
      <TerminalTabLeadingIcon
        agent="claude"
        activityStatus={status}
        shell={undefined}
        showUnreadActivity={false}
        isActive={false}
      />
    </TooltipProvider>
  )
}

describe('TerminalTabLeadingIcon (Prompt)', () => {
  it('일하는 중이면 상태 점 없이 로고 하나가 돈다', () => {
    const markup = renderStatus('working')
    expect(markup).toContain('data-agent-icon="claude"')
    expect(markup).toContain('animate-spin')
    expect(markup).not.toContain('data-agent-spinner')
  })

  it('끝남은 상태 점 없이 돌지 않는 로고 하나', () => {
    const markup = renderStatus('done')
    expect(markup).toContain('data-agent-icon="claude"')
    expect(markup).not.toContain('animate-spin')
    expect(markup).not.toContain('lucide-circle-check')
  })

  it('답을 기다림은 지금처럼 상태 표시를 같이 둔다', () => {
    const markup = renderStatus('permission')
    expect(markup).toContain('lucide-message-circle-question-mark')
    expect(markup).toContain('data-agent-icon="claude"')
  })
})
