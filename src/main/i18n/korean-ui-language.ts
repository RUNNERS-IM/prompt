import { normalizeUiLanguage, UI_LANGUAGE_KOREAN, UI_LANGUAGE_SYSTEM } from '../../shared/ui-language'
import type { UiLanguageDetection } from '../../shared/ui-locale'

/** An absent or unknown system language leaves the one-time migration pending. */
export function isKoreanUiLanguage(
  uiLanguage: unknown,
  readSystemLanguage?: () => UiLanguageDetection | null
): boolean | undefined {
  const language = normalizeUiLanguage(uiLanguage)
  if (language !== UI_LANGUAGE_SYSTEM) {
    return language === UI_LANGUAGE_KOREAN
  }
  const detection = readSystemLanguage?.()
  return detection && detection.status !== 'unknown'
    ? detection.locale === UI_LANGUAGE_KOREAN
    : undefined
}
