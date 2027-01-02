import { getTerminalClipboardSearchEntries } from './terminal-clipboard-search'
import type { SettingsSearchEntry } from './settings-search'
import { PROMPT_SIMPLE_SETTINGS } from '@/lib/prompt-hidden-settings'
import {
  getTerminalAdvancedSearchEntries,
  getTerminalGhosttyImportSearchEntries,
  getTerminalMacOptionSearchEntries,
  getTerminalMacYenSearchEntries
} from './terminal-advanced-platform-search'
import {
  getTerminalPaneAppearanceSearchEntries,
  getTerminalPaneInteractionSearchEntries
} from './terminal-pane-appearance-search'
import {
  getTerminalDarkThemeSearchEntries,
  getTerminalLightThemeSearchEntries,
  getTerminalThemeTargetSearchEntries,
  getTerminalWarpImportSearchEntries,
  getTerminalYamlImportSearchEntries
} from './terminal-theme-search'
import {
  getTerminalCursorSearchEntries,
  getTerminalRenderingSearchEntries,
  getTerminalTypographySearchEntries
} from './terminal-typography-search'
import {
  getTerminalRightClickToPasteSearchEntry,
  getTerminalWindowsPowershellImplementationSearchEntry,
  getTerminalWindowsShellSearchEntry,
  getTerminalWindowsAdministratorSearchEntry
} from './terminal-windows-search'
import {
  getManageSessionsSearchEntries,
  getTerminalWindowSearchEntries
} from './terminal-window-setup-search'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from './settings-search-keywords'

export {
  getTerminalAdvancedTypographySearchEntries,
  getTerminalTypographySearchEntries,
  getTerminalRenderingSearchEntries,
  getTerminalCursorSearchEntries
} from './terminal-typography-search'
export {
  getTerminalPaneAppearanceSearchEntries,
  getTerminalPaneInteractionSearchEntries
} from './terminal-pane-appearance-search'
export {
  getTerminalDarkThemeSearchEntries,
  getTerminalLightThemeSearchEntries,
  getTerminalThemeTargetSearchEntries,
  getTerminalWarpImportSearchEntries,
  getTerminalYamlImportSearchEntries
} from './terminal-theme-search'
export {
  getTerminalAdvancedSearchEntries,
  getTerminalMacOptionSearchEntries,
  getTerminalMacYenSearchEntries,
  getTerminalGhosttyImportSearchEntries
} from './terminal-advanced-platform-search'
export {
  getManageSessionsSearchEntries,
  getTerminalWindowSearchEntries
} from './terminal-window-setup-search'

type TerminalAppearanceSearchOptions = {
  showDesktopThemeImports?: boolean
}

const getTerminalAppearanceSearchEntriesWithoutImports = createLocalizedCatalog(
  (): SettingsSearchEntry[] => [
    // Prompt: 글자 크기 · 글꼴과 테마만 모양 칸에 남는다(TerminalAppearanceSection).
    ...(PROMPT_SIMPLE_SETTINGS
      ? getTerminalTypographySearchEntries().slice(0, 2)
      : getTerminalTypographySearchEntries()),
    ...(PROMPT_SIMPLE_SETTINGS ? [] : getTerminalCursorSearchEntries()),
    ...(PROMPT_SIMPLE_SETTINGS ? [] : getTerminalPaneAppearanceSearchEntries()),
    ...getTerminalThemeTargetSearchEntries(),
    ...getTerminalDarkThemeSearchEntries(),
    ...getTerminalLightThemeSearchEntries(),
    ...(PROMPT_SIMPLE_SETTINGS ? [] : getTerminalWindowSearchEntries())
  ]
)

// Compose catalogs because translated titles cannot reliably identify desktop-only entries.
const getTerminalAppearanceSearchEntriesWithImports = createLocalizedCatalog(
  (): SettingsSearchEntry[] => [
    ...getTerminalAppearanceSearchEntriesWithoutImports(),
    ...getTerminalGhosttyImportSearchEntries(),
    ...getTerminalWarpImportSearchEntries(),
    ...getTerminalYamlImportSearchEntries()
  ]
)

export function getTerminalAppearanceSearchEntries(
  options: TerminalAppearanceSearchOptions = {}
): SettingsSearchEntry[] {
  return !PROMPT_SIMPLE_SETTINGS && (options.showDesktopThemeImports ?? true)
    ? getTerminalAppearanceSearchEntriesWithImports()
    : getTerminalAppearanceSearchEntriesWithoutImports()
}

export function getTerminalPaneSearchEntries(platform: {
  isWindows: boolean
  isWindowsTerminalHost?: boolean
  isMac: boolean
}): SettingsSearchEntry[] {
  const isWindowsTerminalHost = platform.isWindowsTerminalHost ?? platform.isWindows
  // Mirror visible platform controls so search cannot link to hidden options.
  return [
    ...(PROMPT_SIMPLE_SETTINGS ? [] : getTerminalRenderingSearchEntries()),
    ...(PROMPT_SIMPLE_SETTINGS
      ? getTerminalClipboardSearchEntries()
      : getTerminalPaneInteractionSearchEntries()),
    ...(platform.isWindows ? getTerminalWindowsAdministratorSearchEntry() : []),
    ...(!isWindowsTerminalHost
      ? [
          {
            title: translate(
              'auto.components.settings.terminal.search.1733ccd3e9',
              'Terminal shell'
            ),
            description: PROMPT_SIMPLE_SETTINGS
              ? translate(
                  'prompt.settings.terminal.shellOnly',
                  'Shell used for new local terminals.'
                )
              : translate(
                  'auto.components.settings.terminal.search.3de504994c',
                  'Shell and arguments used for new local interactive terminal panes'
                ),
            keywords: [
              ...translateSearchKeyword(
                'auto.components.settings.terminal.search.ddd5efe113',
                'shell'
              ),
              ...translateSearchKeyword(
                'auto.components.settings.terminal.search.f66a7cf715',
                'terminal'
              ),
              ...translateSearchKeyword(
                'auto.components.settings.terminal.search.454df22a5e',
                'fish'
              ),
              ...translateSearchKeyword(
                'auto.components.settings.terminal.search.d26257a80d',
                'zsh'
              ),
              ...translateSearchKeyword(
                'auto.components.settings.terminal.search.bf09070e31',
                'bash'
              ),
              ...translateSearchKeyword(
                'auto.components.settings.terminal.search.7c3ede6f12',
                'nushell'
              ),
              ...(PROMPT_SIMPLE_SETTINGS
                ? []
                : [
                    ...translateSearchKeyword(
                      'auto.components.settings.terminal.search.5304b12d5c',
                      'arguments'
                    ),
                    ...translateSearchKeyword(
                      'auto.components.settings.terminal.search.36ba1a1357',
                      'args'
                    ),
                    ...translateSearchKeyword(
                      'auto.components.settings.terminal.search.50ba80b6dd',
                      'login'
                    ),
                    ...translateSearchKeyword(
                      'auto.components.settings.terminal.search.d9e29543a1',
                      'wrapper'
                    ),
                    ...translateSearchKeyword(
                      'auto.components.settings.terminal.search.d31ed1ac1c',
                      'rcfile'
                    )
                  ])
            ]
          }
        ]
      : []),
    ...(isWindowsTerminalHost
      ? [
          ...getTerminalWindowsShellSearchEntry(),
          ...getTerminalWindowsPowershellImplementationSearchEntry()
        ]
      : []),
    ...(PROMPT_SIMPLE_SETTINGS ? [] : getTerminalRightClickToPasteSearchEntry()),
    // Prompt: 「세션 관리」 묶음은 설정에서 뺐다(2027-01-02 답 1A).
    ...(PROMPT_SIMPLE_SETTINGS ? [] : getManageSessionsSearchEntries()),
    ...getTerminalAdvancedSearchEntries().filter(
      (entry) =>
        !PROMPT_SIMPLE_SETTINGS ||
        entry.title !==
          translate('auto.components.settings.terminal.search.957a0203fc', 'Word separators')
    ),
    ...(!PROMPT_SIMPLE_SETTINGS && platform.isMac
      ? [...getTerminalMacOptionSearchEntries(), ...getTerminalMacYenSearchEntries()]
      : [])
  ]
}
