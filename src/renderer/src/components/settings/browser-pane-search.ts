import type { SettingsSearchEntry } from './settings-search'
import { getBrowserPaneSearchEntries } from './browser-search'
import { getBrowserUsePaneSearchEntries } from './browser-use-search'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { PROMPT_SIMPLE_SETTINGS } from '@/lib/prompt-hidden-settings'
export const getBrowserPaneCombinedSearchEntries = createLocalizedCatalog(
  (): SettingsSearchEntry[] => {
    const browser = getBrowserPaneSearchEntries()
    return [
      ...getBrowserUsePaneSearchEntries(),
      ...(PROMPT_SIMPLE_SETTINGS ? [browser[3], browser[6], browser[10]] : browser)
    ]
  }
)
