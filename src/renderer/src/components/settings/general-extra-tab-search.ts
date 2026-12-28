import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from './settings-search-keywords'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
export const getExtraTabEntries = createLocalizedCatalog(() => [
  {
    title: translate(
      'auto.components.settings.GeneralPane.editor_preview_tabs',
      'Reuse a preview tab when browsing files'
    ),
    description: translate(
      'auto.components.settings.general.search.editor_preview_tabs_short',
      'Browsing files reuses one preview tab instead of opening a new one.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.general.search.preview', 'preview'),
      ...translateSearchKeyword('auto.components.settings.general.search.2a254b725e', 'tab'),
      ...translateSearchKeyword('auto.components.settings.general.search.reuse', 'reuse'),
      ...translateSearchKeyword('auto.components.settings.general.search.replace', 'replace'),
      ...translateSearchKeyword('auto.components.settings.general.search.explorer', 'explorer'),
      ...translateSearchKeyword('auto.components.settings.general.search.italic', 'italic'),
      ...translateSearchKeyword('auto.components.settings.general.search.browsing', 'browsing')
    ]
  },
  {
    title: translate(
      'auto.components.settings.general.search.161a86a9da',
      'Confirm before closing pinned tabs'
    ),
    description: translate(
      'auto.components.settings.general.search.8e593f04fc',
      'Show a confirmation dialog before a pinned tab is closed.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.general.search.867dddea41', 'pinned'),
      ...translateSearchKeyword('auto.components.settings.general.search.5250cf0e48', 'pin'),
      ...translateSearchKeyword('auto.components.settings.general.search.2a254b725e', 'tab'),
      ...translateSearchKeyword('auto.components.settings.general.search.9f8558233a', 'confirm'),
      ...translateSearchKeyword('auto.components.settings.general.search.afa37a34e1', 'close')
    ]
  }
])
