// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { refreshTerminalImeInputContext } from './terminal-ime-input-context-refresh'

it.each(['앱 재활성', '칸 이동', '세션 메시지', '출력 폭주', '목록 변경', '붙여넣기 뒤', '엔터'])(
  '%s 중 조합을 유지하고 한 번만 갱신한다',
  async (reason) => {
    const el = document.createElement('textarea')
    el.className = 'xterm-helper-textarea'
    document.body.appendChild(el)
    el.focus()
    const blur = vi.spyOn(el, 'blur')
    const options = { isMac: true, scheduleRefocus: (callback: () => void) => callback() }
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    try {
      if (reason === '붙여넣기 뒤') {
        el.dispatchEvent(new Event('paste', { bubbles: true }))
      }
      if (reason === '엔터') {
        el.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })
        )
      }
      if (reason === '출력 폭주') {
        for (let i = 0; i < 100; i++) {
          el.style.left = `${i}px`
        }
      }
      if (reason === '목록 변경') {
        document.body.appendChild(document.createElement('aside'))
      }
      if (reason === '세션 메시지') {
        el.dispatchEvent(new InputEvent('beforeinput', { isComposing: true, bubbles: true }))
      }
      refreshTerminalImeInputContext(el, options)
      refreshTerminalImeInputContext(el, options)
      expect(blur).not.toHaveBeenCalled()
    } finally {
      el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }))
    }
    await expect.poll(() => blur.mock.calls.length).toBe(1)
    el.remove()
  }
)
