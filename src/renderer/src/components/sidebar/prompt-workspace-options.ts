import type {
  WorkspaceGroupBy,
  WorkspaceViewOption,
  WorkspaceViewSection
} from '../../../../shared/workspace-view/workspace-view-options'
import { isPromptTwoLevelSidebar } from './prompt-sidebar-layout'

type ShownSection = { section: WorkspaceViewSection; options: WorkspaceViewOption[] }

export type PromptWorkspaceOptionState = {
  groupBy: WorkspaceGroupBy
  hideAutomationGeneratedWorkspaces: boolean
  hideCliCreatedWorkspaces: boolean
}

/** The workspace options menu sections Prompt shows; upstream sections when the card layout is on. */
export function promptWorkspaceViewSections(
  sections: ShownSection[],
  _state: PromptWorkspaceOptionState
): ShownSection[] {
  if (!isPromptTwoLevelSidebar()) {
    return sections
  }
  return sections
    .map(({ section, options }) => ({
      section,
      options: options.filter((option) =>
        ['projects', 'projectOrderBy', 'hideWorkspacesFromOtherDevices'].includes(option.key)
      )
    }))
    .filter(({ options }) => options.length > 0)
}
