import type { MobileUiLocale } from './mobile-ui-locales'

export type LocaleCatalog = Readonly<Record<string, unknown>>

// Literal specifiers: Metro evaluates only the chosen module, and the page build splits each into its own chunk.
const CATALOG_IMPORTS: Record<Exclude<MobileUiLocale, 'en'>, () => Promise<LocaleCatalog>> = {
  de: () => import('./locales/de.json').then((module) => module.default),
  es: () => import('./locales/es.json').then((module) => module.default),
  fr: () => import('./locales/fr.json').then((module) => module.default),
  ja: () => import('./locales/ja.json').then((module) => module.default),
  ko: () => import('./locales/ko.json').then((module) => module.default),
  pt: () => import('./locales/pt.json').then((module) => module.default),
  ru: () => import('./locales/ru.json').then((module) => module.default),
  tr: () => import('./locales/tr.json').then((module) => module.default),
  // 공용 언어 판정은 간체 중국어를 'zh-Hans' 로 돌려준다. 'zh' 칸이면 표에서 못 찾아 영어로 남는다.
  'zh-Hans': () => import('./locales/zh.json').then((module) => module.default),
  'zh-Hant': () => import('./locales/zh-Hant.json').then((module) => module.default)
}

export function importLocaleCatalog(locale: Exclude<MobileUiLocale, 'en'>): Promise<LocaleCatalog> {
  return CATALOG_IMPORTS[locale]()
}
