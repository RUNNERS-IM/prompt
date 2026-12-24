import type { RuntimeTerminalListResult } from '../../../shared/runtime-types'

type LiveTerminalRow = Pick<
  RuntimeTerminalListResult['terminals'][number],
  'ptyId' | 'connected' | 'verdict' | 'agentIdentity' | 'agentSessionId'
>

/**
 * 같은 대화를 다른 터미널이 이미 돌리고 있는지. 탭과 떨어진 터미널까지 본체 목록(`prompt session list` 와
 * 같은 출처)으로 본다. 못 물었으면 null — 그때는 지금처럼 다시 연다.
 * Why: 2026-12-24 m3-pro-1 에서 탭 19개가 같은 대화를 새로 열고, 실패 뒤 저절로 다시 열기까지 성공해
 * 옛 터미널(뒤 작업을 든 채 살아 있음)과 한 대화에 두 창이 붙었다.
 */
export function conversationLiveInOtherTerminal(
  terminals: readonly LiveTerminalRow[] | null,
  agent: string,
  conversationId: string | undefined,
  ownPtyId: string
): boolean | null {
  const id = conversationId?.trim()
  if (!id) {
    return false
  }
  if (!terminals) {
    return null
  }
  return terminals.some(
    (terminal) =>
      terminal.ptyId !== ownPtyId &&
      terminal.connected !== false &&
      terminal.verdict !== 'exited' &&
      terminal.agentIdentity === agent &&
      terminal.agentSessionId === id
  )
}

/** 본체 터미널 목록. 잘렸거나 못 물으면 null. */
export async function readLiveTerminalRows(): Promise<LiveTerminalRow[] | null> {
  if (typeof window === 'undefined' || !window.api?.runtime?.call) {
    return null
  }
  try {
    const response = await window.api.runtime.call({
      method: 'terminal.list',
      params: { limit: 10_000, requireFreshPtyLiveness: true, includeVisualLayouts: false }
    })
    if (!response.ok) {
      return null
    }
    const result = response.result as RuntimeTerminalListResult
    return Array.isArray(result?.terminals) && result.truncated !== true ? result.terminals : null
  } catch {
    return null
  }
}
