import { defineMethod } from '../core'
import {
  PROMPT_TAB_CONVERSATIONS_METHOD,
  PromptTabConversationsParamsSchema,
  type PromptTabConversationRow,
  type PromptTabConversations
} from '../../../../shared/prompt-tab-conversations'
import type { WorkspaceSessionState } from '../../../../shared/workspace-session-state-types'

/** 저장된 탭 배치에서 탭마다 터미널 id 와 대화 번호를 모은다. 읽기만 한다. */
export function promptTabConversationRows(
  session: WorkspaceSessionState | null | undefined,
  worktreeId: string
): PromptTabConversationRow[] {
  if (!session) {
    return []
  }
  const sleeping = Object.values(session.sleepingAgentSessionsByPaneKey ?? {})
  return (session.tabsByWorktree[worktreeId] ?? []).map((tab) => {
    const layout = session.terminalLayoutsByTabId?.[tab.id]
    const ptyIds = new Set<string>(Object.values(layout?.ptyIdsByLeafId ?? {}))
    if (tab.ptyId) {
      ptyIds.add(tab.ptyId)
    }
    const conversationIds = new Set<string>()
    for (const record of sleeping) {
      if (record?.tabId === tab.id && record.providerSession?.id) {
        conversationIds.add(record.providerSession.id)
      }
    }
    if (tab.aiVaultTitle?.sessionId) {
      conversationIds.add(tab.aiVaultTitle.sessionId)
    }
    return {
      tabId: tab.id,
      title: tab.customTitle ?? tab.title ?? '',
      ptyIds: [...ptyIds],
      conversationIds: [...conversationIds]
    }
  })
}

export const PROMPT_TAB_CONVERSATION_METHODS = [
  defineMethod({
    name: PROMPT_TAB_CONVERSATIONS_METHOD,
    permission: 'workspace',
    params: PromptTabConversationsParamsSchema,
    handler: async (params, { runtime }): Promise<PromptTabConversations> => ({
      tabs: promptTabConversationRows(
        runtime.getWorkspaceSessionForWorktree(params.worktree),
        params.worktree
      )
    })
  })
]
