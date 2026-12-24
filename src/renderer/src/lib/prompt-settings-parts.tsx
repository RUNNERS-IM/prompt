import type React from 'react'
import { createContext, use } from 'react'
import { PROMPT_SIMPLE_SETTINGS } from '@/lib/prompt-hidden-settings'

// Prompt 설정을 「기본」(필수 줄) · 「선택」(선택 줄) 두 묶음으로 나눈다(runners-wiki 2026-12-24 설정 필수 · 선택 1B 2B).
// 같은 화면(알림 · 모양 · 일반 · Claude)을 두 쪽에 그리고, 쪽마다 이 값으로 자기 몫의 줄만 보인다.
// 「지움」 줄은 어느 쪽에도 보이지 않는다(값은 그대로 남아 동작한다). 단위 시험에서는 꺼져 Orca 원래 화면이 그대로 시험된다.

/** 지금 그리는 쪽이 보이는 몫. null 은 나누지 않은 쪽이라 지운 줄만 빼고 모두 보인다. */
export type PromptSettingsPart = 'must' | 'optional'
export type PromptSettingsRowPart = PromptSettingsPart | 'removed'

const PromptSettingsPartContext = createContext<PromptSettingsPart | null>(null)

export const PromptSettingsPartProvider = PromptSettingsPartContext.Provider

export function promptSettingsRowVisible(
  row: PromptSettingsRowPart,
  page: PromptSettingsPart | null
): boolean {
  if (!PROMPT_SIMPLE_SETTINGS) {
    return true
  }
  if (row === 'removed') {
    return false
  }
  return page === null || page === row
}

/** 이 몫의 줄이 지금 쪽에 보이는지. */
export function usePromptSettingsRowVisible(row: PromptSettingsRowPart): boolean {
  // Why: 나누지 않는 판(단위 시험 등)에서는 화면 함수를 그냥 불러 시험하는 곳이 있어 React 밖에서도 돌아야 한다.
  // use() 는 조건 안에서 불러도 되는 React 19 함수다.
  if (!PROMPT_SIMPLE_SETTINGS) {
    return true
  }
  return promptSettingsRowVisible(row, use(PromptSettingsPartContext))
}

/** 지금 쪽의 몫(나누지 않은 쪽이면 null). 묶음 제목을 숨길지 정할 때 쓴다. */
export function usePromptSettingsPart(): PromptSettingsPart | null {
  // Why: 위와 같다.
  if (!PROMPT_SIMPLE_SETTINGS) {
    return null
  }
  return use(PromptSettingsPartContext)
}

/** 이 몫일 때만 children 을 그린다. */
export function PromptSettingsRow({
  part,
  children
}: {
  part: PromptSettingsRowPart
  children: React.ReactNode
}): React.JSX.Element | null {
  return usePromptSettingsRowVisible(part) ? <>{children}</> : null
}
