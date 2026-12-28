// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { findSettingsSearchRow, jumpToSettingsSearchRow } from './settings-search-jump'
import { SETTINGS_TARGET_HIGHLIGHT_MS } from './settings-navigation-foundations'

afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

it('같은 글이 여러 번 나와도 지정된 줄을 먼저 찾는다', () => {
  const pane = document.createElement('section')
  pane.innerHTML = '<label>글자 크기</label><div id="chat-size">크기</div>'
  expect(
    findSettingsSearchRow(pane, '글자 크기', [{ title: '글자 크기', targetSectionId: 'chat-size' }])
  ).toBe(pane.lastElementChild)
})

it('검색이 풀린 뒤 선택한 칸에서만 한국어 키워드로 찾아 강조했다가 지운다', () => {
  vi.useFakeTimers()
  document.body.innerHTML =
    '<section data-settings-section="other"><label>한도</label></section><section data-settings-section="prompt-account"><div data-settings-search-title="Claude" data-settings-search-keywords="사용량 한도 요금제"></div></section>'
  const row = document.querySelector<HTMLElement>('[data-settings-search-title]')!
  row.scrollIntoView = vi.fn()
  const cancel = jumpToSettingsSearchRow(document.body, 'prompt-account', '한도', [])
  vi.advanceTimersToNextFrame()
  expect(row.scrollIntoView).toHaveBeenCalledTimes(1)
  expect(row.hasAttribute('data-settings-search-hit')).toBe(true)
  vi.advanceTimersByTime(SETTINGS_TARGET_HIGHLIGHT_MS)
  expect(row.hasAttribute('data-settings-search-hit')).toBe(false)
  cancel()
})
