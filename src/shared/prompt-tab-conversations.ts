// Prompt: 탭마다 어느 대화(Claude · Codex 대화 번호)를 이어 쓰는지 본체 저장소에서 읽어 준다.
// Why: 2026-12-24 m3-pro-1 에서 같은 대화를 가진 탭이 한 벌 더 생겼고, 겹친 터미널을 닫은 뒤에도 터미널 없는
// 탭이 옆 목록에 남았다. 터미널 목록에는 잠든 탭의 대화 번호가 없어 `prompt session dedupe` 가 그 탭을 못 찾았다.
import { z } from 'zod'

export const PROMPT_TAB_CONVERSATIONS_METHOD = 'prompt.tabs.conversations'

export const PromptTabConversationsParamsSchema = z.object({
  worktree: z.string().min(1).max(4096)
})

export type PromptTabConversationRow = {
  tabId: string
  title: string
  /** 이 탭의 칸들이 쓰는 터미널(pty) id. */
  ptyIds: string[]
  /** 잠든 칸 기록 · 탭 제목 기록에 남은 대화 번호. */
  conversationIds: string[]
}

export type PromptTabConversations = { tabs: PromptTabConversationRow[] }
