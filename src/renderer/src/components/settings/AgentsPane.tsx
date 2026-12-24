import {
  getClaudeSubagentNavigationTitle,
  getClaudeSubagentNavigationDescription
} from './claude-subagent-navigation-copy'
import type { GlobalSettings } from '../../../../shared/global-settings-types'
import { getLocalExecutionHostLabel } from '../../../../shared/execution-host'
import { useAppStore } from '@/store'
import { AgentAwakeSetting } from './AgentAwakeSetting'
import { AgentCacheTimerSection } from './AgentCacheTimerSection'
import { PromptDefaultModelSetting } from '../prompt-session-card/PromptDefaultModelSetting'
import { AgentRuntimeSetting } from './AgentRuntimeSetting'
import { CodexTerminalServerIsolationSetting } from './CodexTerminalServerIsolationSetting'
import { CodexHistorySharingSetting } from './CodexHistorySharingSetting'
import {
  getAgentGeneratedTabTitlesDescription,
  getAgentGeneratedTabTitlesTitle
} from './agent-generated-tab-title-copy'
import { getAgentStatusHooksDescription, getAgentStatusHooksTitle } from './agent-status-hooks-copy'
import {
  getAgentWorkspaceTrustDescription,
  getAgentWorkspaceTrustTitle
} from './agent-workspace-trust-copy'
import { SettingsSubsectionHeader, SettingsSwitchRow } from './SettingsFormControls'
import { isPairedWebClientWindow } from '@/lib/desktop-window-chrome'
import { getAgentsPaneSearchEntries } from './agents-search'
import {
  buildAgentAvailabilitySettingsUpdate,
  createAgentAvailabilityUpdateQueue
} from './agent-availability-settings'
import { AgentAvailabilityControl } from './AgentCatalogRow'
import { AgentLaunchSettingsSection } from './AgentLaunchSettingsSection'
import {
  AgentPermissionsSetting,
  type AgentPermissionsSettingProps
} from './AgentPermissionsSetting'
import type { SettingsHostScope } from './settings-host-scope'
import { PROMPT_SIMPLE_SETTINGS } from '@/lib/prompt-hidden-settings'
import { PromptSettingsRow } from '@/lib/prompt-settings-parts'
import { translate } from '@/i18n/i18n'

export {
  buildAgentAvailabilitySettingsUpdate,
  createAgentAvailabilityUpdateQueue,
  getAgentsPaneSearchEntries,
  AgentAvailabilityControl,
  AgentPermissionsSetting
}

type AgentSettingProps = {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void | Promise<void>
}

type AgentsPaneProps = AgentSettingProps & {
  /** Host whose agent launch settings and detected agents the pane shows. */
  hostScope: SettingsHostScope
  wslSupportedPlatform?: boolean
  wslAvailable?: boolean
  wslDistros?: string[]
  wslCapabilitiesLoading?: boolean
}

export function AgentsPane({
  settings,
  updateSettings,
  hostScope,
  wslSupportedPlatform,
  wslAvailable,
  wslDistros,
  wslCapabilitiesLoading
}: AgentsPaneProps): React.JSX.Element {
  const refreshLocalAgents = useAppStore((state) => state.refreshDetectedAgents)
  return (
    <div className="space-y-8">
      <AgentLaunchSettingsSection
        settings={settings}
        updateSettings={updateSettings}
        hostScope={hostScope}
        renderPermissions={renderAgentPermissions}
      />
      {!PROMPT_SIMPLE_SETTINGS ? (
        <section className="space-y-3">
          <CodexHistorySharingSetting
            settings={settings}
            updateSettings={updateSettings}
            hostScope={hostScope}
          />
        </section>
      ) : null}
      <section className="space-y-8">
        <SettingsSubsectionHeader
          title={
            PROMPT_SIMPLE_SETTINGS
              ? translate('prompt.settings.claude.sessionGroup', 'Claude sessions')
              : getLocalExecutionHostLabel()
          }
        />
        <AgentRuntimeSetting
          settings={settings}
          updateSettings={updateSettings}
          refresh={() => refreshLocalAgents(undefined, { wakeWslDistro: true })}
          wslSupportedPlatform={wslSupportedPlatform}
          wslAvailable={wslAvailable}
          wslDistros={wslDistros}
          wslCapabilitiesLoading={wslCapabilitiesLoading}
        />
        <PromptSettingsRow part="optional">
          <AgentStatusHooksSetting settings={settings} updateSettings={updateSettings} />
        </PromptSettingsRow>
        <PromptSettingsRow part="optional">
          <SettingsSwitchRow
            label={getClaudeSubagentNavigationTitle()}
            description={getClaudeSubagentNavigationDescription()}
            checked={settings.claudeSubagentNavigationEnabled !== false}
            onChange={() =>
              updateSettings({
                claudeSubagentNavigationEnabled: settings.claudeSubagentNavigationEnabled === false
              })
            }
            ariaLabel={getClaudeSubagentNavigationTitle()}
          />
        </PromptSettingsRow>
        {!isPairedWebClientWindow() ? (
          <>
            <PromptSettingsRow part="optional">
              <AgentWorkspaceTrustSetting settings={settings} updateSettings={updateSettings} />
            </PromptSettingsRow>
            {!PROMPT_SIMPLE_SETTINGS ? (
              <CodexTerminalServerIsolationSetting
                settings={settings}
                updateSettings={updateSettings}
              />
            ) : null}
          </>
        ) : null}
        <PromptSettingsRow part="optional">
          <AgentGeneratedTabTitlesSetting settings={settings} updateSettings={updateSettings} />
        </PromptSettingsRow>
        {!isPairedWebClientWindow() ? (
          <PromptSettingsRow part="must">
            <AgentAwakeSetting settings={settings} updateSettings={updateSettings} />
          </PromptSettingsRow>
        ) : null}
        <PromptSettingsRow part="must">
          <PromptDefaultModelSetting settings={settings} updateSettings={updateSettings} />
        </PromptSettingsRow>
        {!PROMPT_SIMPLE_SETTINGS ? (
          <AgentCacheTimerSection settings={settings} updateSettings={updateSettings} />
        ) : null}
      </section>
      {/* 캐시 타이머는 제목이 있는 묶음이라 Prompt 에서는 칸 안에 넣지 않고 따로 둔다. */}
      {/* 캐시 타이머는 Prompt 에서 지웠다(2026-12-24 설정 정리 2B). */}
    </div>
  )
}

function renderAgentPermissions(props: AgentPermissionsSettingProps): React.ReactNode {
  return <AgentPermissionsSetting {...props} />
}

export function AgentStatusHooksSetting({ settings, updateSettings }: AgentSettingProps) {
  const enabled = settings.agentStatusHooksEnabled !== false
  return (
    <section className="space-y-3">
      <SettingsSwitchRow
        label={getAgentStatusHooksTitle()}
        description={getAgentStatusHooksDescription()}
        checked={enabled}
        onChange={() => updateSettings({ agentStatusHooksEnabled: !enabled })}
        ariaLabel={getAgentStatusHooksTitle()}
      />
    </section>
  )
}

export function AgentWorkspaceTrustSetting({ settings, updateSettings }: AgentSettingProps) {
  const enabled = settings.agentWorkspaceTrustEnabled !== false
  return (
    <section className="space-y-3">
      <SettingsSwitchRow
        label={getAgentWorkspaceTrustTitle()}
        description={getAgentWorkspaceTrustDescription()}
        checked={enabled}
        onChange={() => updateSettings({ agentWorkspaceTrustEnabled: !enabled })}
        ariaLabel={getAgentWorkspaceTrustTitle()}
      />
    </section>
  )
}

export function AgentGeneratedTabTitlesSetting({ settings, updateSettings }: AgentSettingProps) {
  const enabled = settings.tabAutoGenerateTitle === true
  return (
    <section className="space-y-3">
      <SettingsSwitchRow
        label={getAgentGeneratedTabTitlesTitle()}
        description={getAgentGeneratedTabTitlesDescription()}
        checked={enabled}
        onChange={() => updateSettings({ tabAutoGenerateTitle: !enabled })}
        ariaLabel={getAgentGeneratedTabTitlesTitle()}
      />
    </section>
  )
}
