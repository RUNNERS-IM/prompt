import type { SupportedUiLocale } from '../../../src/shared/ui-locale'

// 휴대폰에 번역 파일이 있는 언어만. 공용 판정은 데스크톱 언어(20개)까지 알아보지만, 휴대폰에 없는
// 언어를 고르면 영어로 남고 다음 선호 언어(예: 이탈리아어 다음 독일어)로 넘어가지 못한다.
export const MOBILE_UI_LOCALES = [
  'en',
  'zh-Hans',
  'zh-Hant',
  'ko',
  'ja',
  'es',
  'fr',
  'pt',
  'ru',
  'tr',
  'de'
] as const satisfies readonly SupportedUiLocale[]

export type MobileUiLocale = (typeof MOBILE_UI_LOCALES)[number]

export function isMobileUiLocale(value: unknown): value is MobileUiLocale {
  return MOBILE_UI_LOCALES.some((locale) => locale === value)
}

export const MOBILE_DEFAULT_UI_LOCALE: MobileUiLocale = 'en'
