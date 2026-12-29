import { expect, it, vi } from 'vitest'
import { WORKSPACE_VIEW_OPTIONS } from '../../../../shared/workspace-view/workspace-view-options'
import { promptWorkspaceViewSections } from './prompt-workspace-options'
import { isPromptTwoLevelSidebar } from './prompt-sidebar-layout'

vi.mock('./prompt-sidebar-layout', () => ({ isPromptTwoLevelSidebar: vi.fn() }))

it('이미 설정한 정렬과 숨김 값은 유지하고 프로젝트 순서와 다른 기기 거르기만 남긴다', () => {
  const sections = WORKSPACE_VIEW_OPTIONS.map((option) => ({
    section: option.section,
    options: [option]
  }))
  const state = Object.freeze({
    groupBy: 'repo',
    hideAutomationGeneratedWorkspaces: true,
    hideCliCreatedWorkspaces: true
  } as const)
  vi.mocked(isPromptTwoLevelSidebar).mockReturnValue(true)
  const visible = promptWorkspaceViewSections(sections, state)
  expect(visible.flatMap((s) => s.options.map((o) => o.key))).toEqual([
    'projects',
    'projectOrderBy',
    'hideWorkspacesFromOtherDevices'
  ])
  vi.mocked(isPromptTwoLevelSidebar).mockReturnValue(false)
  expect(promptWorkspaceViewSections(sections, state)).toBe(sections)
})
