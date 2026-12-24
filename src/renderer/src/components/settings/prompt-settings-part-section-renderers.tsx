import type React from 'react'
import { translate } from '@/i18n/i18n'
import { PROMPT_SIMPLE_SETTINGS } from '@/lib/prompt-hidden-settings'
import { PromptSettingsPartProvider } from '@/lib/prompt-settings-parts'
import { SettingsSection } from './SettingsSection'
import { NotificationsPane } from './NotificationsPane'
import { agentsPane } from './settings-capability-section-renderers'
import { appearancePane } from './settings-interface-secondary-section-renderers'
import { generalPane } from './settings-setup-workflow-section-renderers'
import type { SettingsRenderContext } from './settings-render-context'

// Prompt 설정 「선택」 묶음 쪽(runners-wiki 2026-12-24 설정 필수 · 선택 1B): 「기본」 쪽 화면을 한 번 더 그리되
// 선택 줄만 보인다. 「Claude 세부」는 자기 쪽이고, 나머지 셋은 터미널 · 고급 쪽 아래에 붙는다(prompt-hidden-settings.ts).

function optionalCopy(
  context: SettingsRenderContext,
  id: string,
  pane: () => React.ReactNode
): React.JSX.Element | null {
  if (!PROMPT_SIMPLE_SETTINGS) {
    return null
  }
  return (
    <SettingsSection id={id} title="" description="">
      {context.view.isSectionMounted(id) ? (
        <PromptSettingsPartProvider value="optional">{pane()}</PromptSettingsPartProvider>
      ) : null}
    </SettingsSection>
  )
}

export function renderPromptClaudeDetailSettingsSection(
  context: SettingsRenderContext
): React.JSX.Element | null {
  if (!PROMPT_SIMPLE_SETTINGS) {
    return null
  }
  const { navigation, view } = context
  return (
    <SettingsSection
      id="prompt-claude-detail"
      title={translate('prompt.settings.claudeDetail.title', 'Claude Details')}
      description={translate(
        'prompt.settings.claudeDetail.description',
        'Launch command, status hooks, tab titles, and usage analytics.'
      )}
      searchEntries={navigation.getSectionSearchEntries('prompt-claude-detail')}
    >
      {view.isSectionMounted('prompt-claude-detail') ? (
        <PromptSettingsPartProvider value="optional">
          {agentsPane(context)}
        </PromptSettingsPartProvider>
      ) : null}
    </SettingsSection>
  )
}

export function renderPromptOptionalCopySettingsSections(
  context: SettingsRenderContext
): React.JSX.Element | null {
  if (!PROMPT_SIMPLE_SETTINGS || !context.model.showDesktopOnlySettings) {
    return null
  }
  const { model } = context
  return (
    <>
      {optionalCopy(context, 'prompt-appearance-more', () => appearancePane(context))}
      {optionalCopy(context, 'prompt-notifications-more', () => (
        <NotificationsPane settings={model.settings} updateSettings={model.updateSettings} />
      ))}
      {optionalCopy(context, 'prompt-general-more', () => generalPane(context))}
    </>
  )
}
