import { expect, it, vi } from 'vitest'
import { getBrowserPaneCombinedSearchEntries } from './browser-pane-search'
import { getBrowserPaneSearchEntries } from './browser-search'
import {
  getGeneralWorkspaceSearchEntries,
  getGeneralNavigationSearchEntries
} from './general-search'
import { getGitPaneSearchEntries } from './git-search'
import { getTerminalPaneSearchEntries, getTerminalAppearanceSearchEntries } from './terminal-search'
import { getAgentsPaneSearchEntries } from './agents-search'
import { getNotificationsPaneSearchEntries } from './notifications-search'
import { isPromptVisibleSettingsSection } from '@/lib/prompt-hidden-settings'
vi.mock(import('../../../../shared/prompt-upstream'), async (importOriginal) => ({
  ...(await importOriginal()),
  PROMPT_BLOCK_UPSTREAM_SERVICES: true
}))
it('Prompt 에서 볼 수 있는 설정만 검색한다', () => {
  const entries = getTerminalPaneSearchEntries({ isMac: true, isWindows: false })
  const searchable = [
    ...entries,
    ...getTerminalAppearanceSearchEntries(),
    ...getGeneralWorkspaceSearchEntries(),
    ...getGeneralNavigationSearchEntries(),
    ...getGitPaneSearchEntries(),
    ...getAgentsPaneSearchEntries(),
    ...getNotificationsPaneSearchEntries()
  ].map((e) => e.title)
  expect(searchable).toEqual(
    expect.arrayContaining([
      'Terminal shell',
      'Trim gutter on copy',
      'Copy on select',
      'Maximum running terminals',
      'Scrollback rows',
      'Font family',
      'Agent permissions',
      'Auto-rename branch & worktree',
      'Open in apps'
    ])
  )
  expect(
    searchable.filter((x) =>
      /Nest workspaces|Word separators|mouse|preview tab|pinned tabs|OSC 52|Ghostty|Warp|Yaml|Terminal bell|group order|compare base|Branch name command template|Option as Alt|Scroll speed|GPU acceleration|Generate tab titles|[Ss]tatus hooks/.test(
        x
      )
    )
  ).toEqual([])
  const browser = getBrowserPaneSearchEntries()
  const actual = getBrowserPaneCombinedSearchEntries().map((x) => x.title)
  expect(browser.filter((x) => actual.includes(x.title))).toEqual([
    browser[3],
    browser[6],
    browser[10]
  ])
  expect(isPromptVisibleSettingsSection({ id: 'stats' })).toBe(false)
})
