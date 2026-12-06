import { describe, expect, it, vi } from 'vitest'

vi.mock('expo-localization', () => ({ getLocales: () => [] }))

const { resolveUiLocaleFromTags } = await import('./system-ui-locale')

describe('resolveUiLocaleFromTags', () => {
  it.each([
    [['zh-Hant-TW'], 'zh-Hant'],
    [['zh-TW'], 'zh-Hant'],
    [['zh_HK'], 'zh-Hant'],
    [['zh-Hans-TW'], 'zh-Hans'],
    [['zh-Hant-CN'], 'zh-Hant'],
    [['zh-CN'], 'zh-Hans'],
    [['zh-Latn-CN', 'ja-JP'], 'ja'],
    [['pt-PT'], 'pt'],
    [['it-IT', 'de-AT'], 'de'],
    [['it-IT'], 'en'],
    // 데스크톱만 아는 언어(아랍어 · 베트남어)는 건너뛰고 휴대폰에 있는 다음 언어로.
    [['ar-SA', 'vi-VN', 'ko-KR'], 'ko'],
    [['zh-Hans-CN'], 'zh-Hans'],
    [[], 'en'],
    [['', 'x-pseudo', 'tr'], 'tr']
  ])('resolves %j to %s', (tags, expected) => {
    expect(resolveUiLocaleFromTags(tags)).toBe(expected)
  })
})
