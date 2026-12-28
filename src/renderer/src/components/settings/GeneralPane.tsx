import type React from 'react'
import type { GlobalSettings } from '../../../../shared/global-settings-types'
import { useAppStore } from '../../store'
import { PROMPT_SIMPLE_SETTINGS } from '@/lib/prompt-hidden-settings'
import { CliSection } from './CliSection'
import { GeneralEditorSettingsSection } from './GeneralEditorSettingsSection'
import { GeneralSupportSection } from './GeneralSupportSection'
import { GeneralUpdateSettingsSection } from './GeneralUpdateSettingsSection'
import { GeneralWorkspaceSettingsSection } from './GeneralWorkspaceSettingsSection'
import {
  getGeneralCliSearchEntries,
  getGeneralEditorSearchEntries,
  getGeneralNavigationSearchEntries,
  getGeneralPaneSearchEntries,
  getGeneralSupportSearchEntries,
  getGeneralUpdateSearchEntries,
  getGeneralWorkspaceSearchEntries
} from './general-search'
import { getGeneralProjectRuntimeSearchEntries } from './general-project-runtime-search'
import { RecentTabOrderControl } from './RecentTabOrderControl'
import { SettingsSectionStack } from './SettingsSectionStack'
import { matchesSettingsSearch, type SettingsSearchEntry } from './settings-search'
import { SearchableSetting } from './SearchableSetting'
import { SettingsSubsectionHeader, SettingsSwitchRow } from './SettingsFormControls'
import { translate } from '@/i18n/i18n'
import { usePromptSettingsPart } from '@/lib/prompt-settings-parts'
import { DefaultWindowsProjectRuntimeSetting } from './DefaultWindowsProjectRuntimeSetting'
import { defaultScopeHost } from '@/lib/default-creation-host'
import { PromptGeneralAppSettingsSection } from './PromptGeneralAppSettingsSection'
import { getPromptAppRows, getPromptUpdateRows } from './prompt-general-app-search'
import { PROMPT_BLOCK_UPSTREAM_SERVICES } from '../../../../shared/prompt-upstream'

export {
  createAutoSaveDelayDraftState,
  updateAutoSaveDelayDraftState,
  type AutoSaveDelayDraftState
} from './auto-save-delay-draft'
export { shouldCommitOpenInApplicationsDraft } from './OpenInMenuSetting'

type GeneralSearchEntry = ReturnType<typeof getGeneralNavigationSearchEntries>[number]

export function getDesktopPlatformFromUserAgent(userAgent: string): 'darwin' | 'win32' | 'other' {
  if (userAgent.includes('Mac')) {
    return 'darwin'
  }
  if (userAgent.includes('Windows')) {
    return 'win32'
  }
  return 'other'
}

export { getGeneralPaneSearchEntries }

/** Gate Windows directly: empty search matches empty entries and would leave an orphan header after the inner control self-hides. */
export function shouldShowProjectRuntimeSection(
  wslSupportedPlatform: boolean | undefined,
  searchQuery: string,
  projectRuntimeSearchEntries: SettingsSearchEntry[]
): boolean {
  return (
    Boolean(wslSupportedPlatform) && matchesSettingsSearch(searchQuery, projectRuntimeSearchEntries)
  )
}

export function getTabOrderControlSearchKeywords(
  navigationEntries: GeneralSearchEntry[] = getGeneralNavigationSearchEntries()
): string[] {
  const tabOrderSearchEntry = navigationEntries[0]
  return tabOrderSearchEntry
    ? [
        tabOrderSearchEntry.title,
        tabOrderSearchEntry.description ?? '',
        ...(tabOrderSearchEntry.keywords ?? [])
      ]
    : []
}

const EMPTY_WSL_DISTROS: string[] = []

type GeneralPaneProps = {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
  updateSettingsOrThrow?: (updates: Partial<GlobalSettings>) => void | Promise<void>
  fontSuggestions: string[]
  onRequestFontSuggestions?: () => void
  wslSupportedPlatform?: boolean
  wslAvailable?: boolean
  wslDistros?: string[]
  wslCapabilitiesLoading?: boolean
}

export function GeneralPane({
  settings,
  updateSettings,
  updateSettingsOrThrow,
  fontSuggestions,
  onRequestFontSuggestions,
  wslSupportedPlatform,
  wslAvailable,
  wslDistros = EMPTY_WSL_DISTROS,
  wslCapabilitiesLoading
}: GeneralPaneProps): React.JSX.Element {
  const promptPart = usePromptSettingsPart()
  const searchQuery = useAppStore((s) => s.settingsSearchQuery)
  const sourceDefaultsSupportedRuntimeEnvironmentId = useAppStore(
    (s) => s.worktreeVisibilitySourceDefaultsSupportedRuntimeEnvironmentId
  )
  const defaultsSupportedRuntimeEnvironmentId = useAppStore(
    (s) => s.worktreeVisibilityDefaultsSupportedRuntimeEnvironmentId
  )
  // Until Settings chooses a host, the store mirrors visibility defaults from the default scope host.
  const activeRuntimeTarget = defaultScopeHost(settings)
  const defaultsSupported =
    activeRuntimeTarget.kind === 'local' ||
    activeRuntimeTarget.environmentId === defaultsSupportedRuntimeEnvironmentId
  const sourceDefaultsSupported =
    defaultsSupported &&
    (activeRuntimeTarget.kind === 'local' ||
      activeRuntimeTarget.environmentId === sourceDefaultsSupportedRuntimeEnvironmentId)
  const generalNavigationSearchEntries = getGeneralNavigationSearchEntries()
  const tabOrderKeywords = getTabOrderControlSearchKeywords(generalNavigationSearchEntries)
  const projectRuntimeSearchEntries = wslSupportedPlatform
    ? getGeneralProjectRuntimeSearchEntries()
    : []

  // Prompt 설정 정리 1B: 「기본」 쪽은 앱 · 업데이트, 탐색 · 작업 공간 · CLI 는 고급 쪽 아래에 붙는다.
  const showMust = promptPart !== 'optional'
  const showOptional = promptPart !== 'must'
  const visibleSections = [
    showMust &&
    PROMPT_BLOCK_UPSTREAM_SERVICES &&
    matchesSettingsSearch(searchQuery, getPromptAppRows()) ? (
      <PromptGeneralAppSettingsSection
        key="prompt-app"
        settings={settings}
        updateSettings={updateSettings}
      />
    ) : null,
    showOptional && matchesSettingsSearch(searchQuery, generalNavigationSearchEntries) ? (
      <section key="navigation" className="space-y-4">
        <SettingsSubsectionHeader
          title={translate('auto.components.settings.GeneralPane.d58fccfd84', 'Navigation')}
        />
        <RecentTabOrderControl
          ctrlTabOrderMode={settings.ctrlTabOrderMode ?? 'mru'}
          keywords={tabOrderKeywords}
          updateSettings={updateSettings}
        />
        {!PROMPT_SIMPLE_SETTINGS && (
          <>
            {' '}
            <SearchableSetting
              title={translate(
                'auto.components.settings.GeneralPane.editor_preview_tabs',
                'Reuse a preview tab when browsing files'
              )}
              description={translate(
                'auto.components.settings.GeneralPane.editor_preview_tabs_description',
                'Single-clicking a file in the Explorer, or following a link in Markdown source, reuses one italic preview tab per group instead of opening a new one. Editing, double-clicking, or pinning keeps that tab open. Turn this off to give every file its own tab.'
              )}
              keywords={['preview', 'tab', 'editor', 'explorer', 'reuse', 'replace', 'italic']}
            >
              <SettingsSwitchRow
                label={translate(
                  'auto.components.settings.GeneralPane.editor_preview_tabs',
                  'Reuse a preview tab when browsing files'
                )}
                description={translate(
                  'auto.components.settings.GeneralPane.editor_preview_tabs_description',
                  'Single-clicking a file in the Explorer, or following a link in Markdown source, reuses one italic preview tab per group instead of opening a new one. Editing, double-clicking, or pinning keeps that tab open. Turn this off to give every file its own tab.'
                )}
                checked={settings.editorPreviewTabsEnabled ?? true}
                onChange={() =>
                  updateSettings({
                    editorPreviewTabsEnabled: !(settings.editorPreviewTabsEnabled ?? true)
                  })
                }
              />
            </SearchableSetting>
            <SearchableSetting
              title={translate(
                'auto.components.settings.GeneralPane.5cb5475664',
                'Confirm before closing pinned tabs'
              )}
              description={translate(
                'auto.components.settings.GeneralPane.36b2a5dc6d',
                'Show a confirmation dialog before a pinned tab is closed.'
              )}
              keywords={['pinned', 'tab', 'confirm', 'close']}
            >
              <SettingsSwitchRow
                label={translate(
                  'auto.components.settings.GeneralPane.5cb5475664',
                  'Confirm before closing pinned tabs'
                )}
                description={translate(
                  'auto.components.settings.GeneralPane.36b2a5dc6d',
                  'Show a confirmation dialog before a pinned tab is closed.'
                )}
                checked={settings.confirmClosePinnedTab ?? true}
                onChange={() =>
                  updateSettings({
                    confirmClosePinnedTab: !(settings.confirmClosePinnedTab ?? true)
                  })
                }
              />
            </SearchableSetting>
          </>
        )}
        <SearchableSetting
          title={translate(
            'auto.components.settings.GeneralPane.confirm_running_work_close',
            'Confirm before closing active chats or terminals'
          )}
          description={translate(
            'auto.components.settings.GeneralPane.confirm_running_work_close_description',
            'Ask before stopping an active agent or command when closing its chat or terminal.'
          )}
          keywords={['chat', 'terminal', 'agent', 'command', 'confirm', 'close', 'OMP']}
        >
          <SettingsSwitchRow
            label={translate(
              'auto.components.settings.GeneralPane.confirm_running_work_close',
              'Confirm before closing active chats or terminals'
            )}
            description={translate(
              'auto.components.settings.GeneralPane.confirm_running_work_close_description',
              'Ask before stopping an active agent or command when closing its chat or terminal.'
            )}
            checked={!settings.skipCloseTerminalWithRunningProcessConfirm}
            onChange={() =>
              updateSettings({
                skipCloseTerminalWithRunningProcessConfirm:
                  !settings.skipCloseTerminalWithRunningProcessConfirm
              })
            }
          />
        </SearchableSetting>
      </section>
    ) : null,
    showOptional && matchesSettingsSearch(searchQuery, getGeneralWorkspaceSearchEntries()) ? (
      <GeneralWorkspaceSettingsSection
        key="workspace"
        settings={settings}
        updateSettings={updateSettings}
        updateSettingsOrThrow={updateSettingsOrThrow}
        defaultsSupported={defaultsSupported}
        sourceDefaultsSupported={sourceDefaultsSupported}
      />
    ) : null,
    shouldShowProjectRuntimeSection(
      wslSupportedPlatform,
      searchQuery,
      projectRuntimeSearchEntries
    ) ? (
      <section key="project-runtime" className="space-y-4">
        <SettingsSubsectionHeader
          title={translate(
            'auto.components.settings.GeneralPane.projectRuntime',
            'Project Runtime'
          )}
          description={translate(
            'auto.components.settings.GeneralPane.projectRuntimeDescription',
            'Default runtime for local Windows projects that do not override it.'
          )}
        />
        <DefaultWindowsProjectRuntimeSetting
          settings={settings}
          updateSettings={updateSettings}
          wslSupportedPlatform={Boolean(wslSupportedPlatform)}
          wslAvailable={Boolean(wslAvailable)}
          wslDistros={wslDistros}
          wslCapabilitiesLoading={Boolean(wslCapabilitiesLoading)}
        />
      </section>
    ) : null,
    !PROMPT_SIMPLE_SETTINGS &&
    matchesSettingsSearch(searchQuery, getGeneralEditorSearchEntries()) ? (
      <GeneralEditorSettingsSection
        key="editor"
        settings={settings}
        updateSettings={updateSettings}
        fontSuggestions={fontSuggestions}
        onRequestFontSuggestions={onRequestFontSuggestions}
      />
    ) : null,
    showOptional && matchesSettingsSearch(searchQuery, getGeneralCliSearchEntries()) ? (
      <CliSection
        key="cli"
        currentPlatform={getDesktopPlatformFromUserAgent(navigator.userAgent)}
        settings={settings}
        wslSupportedPlatform={wslSupportedPlatform}
        wslAvailable={wslAvailable}
        wslCapabilitiesLoading={wslCapabilitiesLoading}
      />
    ) : null,
    showMust &&
    matchesSettingsSearch(searchQuery, [
      ...getGeneralUpdateSearchEntries(),
      ...getPromptUpdateRows()
    ]) ? (
      <GeneralUpdateSettingsSection
        key="updates"
        settings={settings}
        updateSettings={updateSettings}
      />
    ) : null
    // Render Support separately so its placeholder/divider can collapse without leaving a dangling separator.
  ]

  return (
    <div className="space-y-6">
      <SettingsSectionStack sections={visibleSections} spacing="section" />
      {/* Prompt: no "Star on GitHub" row in an in-house app. */}
      {!PROMPT_BLOCK_UPSTREAM_SERVICES &&
      showMust &&
      matchesSettingsSearch(searchQuery, getGeneralSupportSearchEntries()) ? (
        <GeneralSupportSection
          hasPrecedingSections={visibleSections.some((section) => section !== null)}
        />
      ) : null}
    </div>
  )
}
