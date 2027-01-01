import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getVersion: () => '2.7.10101' }, shell: { openExternal: vi.fn() } }))

import { promptContactOsName, promptContactUrl } from './prompt-contact'
import { buildPromptContactUrl } from '../../shared/prompt-upstream'

describe('Prompt 문의 주소', () => {
  it('macOS 는 제품 번호 두 칸', () => {
    expect(promptContactOsName('darwin', '26.5.1', '25.5.0')).toBe('macOS 26.5')
    expect(promptContactOsName('darwin', '26', '25.0.0')).toBe('macOS 26.0')
  })
  it('Windows · Linux', () => {
    expect(promptContactOsName('win32', '10.0.26100', '10.0.26100')).toBe('Windows 10.0.26100')
    expect(promptContactOsName('linux', '', '6.8.0')).toBe('Linux 6.8.0')
  })
  it('주소 인코딩', () => {
    expect(buildPromptContactUrl('2.6.123104', 'macOS 26.5')).toBe(
      'https://runners.im/contact?app=Prompt&v=2.6.123104&os=macOS+26.5'
    )
    expect(promptContactUrl()).toMatch(/^https:\/\/runners\.im\/contact\?app=Prompt&v=2\.7\.10101&os=/)
  })
})
