import { describe, expect, it, vi } from 'vitest'

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(), setItem: vi.fn() }
}))
vi.mock('./mobile-i18n', () => ({ activateMobileUiLocale: vi.fn(() => Promise.resolve()) }))
vi.mock('expo-localization', () => ({ getLocales: () => [] }))

import {
  isMobileUiLanguagePreference,
  resolveMobileUiLocale,
  upgradeStoredPreference
} from './ui-language-preference'

describe('mobile ui language preference', () => {
  it('accepts only languages the phone has translations for', () => {
    expect(isMobileUiLanguagePreference('zh-Hans')).toBe(true)
    expect(isMobileUiLanguagePreference('system')).toBe(true)
    expect(isMobileUiLanguagePreference('zh')).toBe(false)
    expect(isMobileUiLanguagePreference('ar')).toBe(false)
  })

  it('upgrades the old Simplified Chinese choice', () => {
    expect(upgradeStoredPreference('zh')).toBe('zh-Hans')
    expect(upgradeStoredPreference('ko')).toBe('ko')
    expect(upgradeStoredPreference(null)).toBe(null)
  })

  it('follows a Simplified Chinese phone', () => {
    expect(resolveMobileUiLocale('system', ['zh-Hans-CN'])).toBe('zh-Hans')
  })
})
