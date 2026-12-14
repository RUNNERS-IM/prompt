import { useMemo } from 'react'
import type { HttpLinkSourceOwner } from '@/lib/http-link-routing'
import type { TerminalFileLinkActionDeps } from './terminal-file-link-actions'

/**
 * 마우스가 올라가 있는 터미널 파일 경로 하나. 경로를 누르면 팝업 없이 기본 앱으로 바로 열리므로(2026-12-05),
 * 경로 복사 · Finder 보기 · Prompt 안에서 열기는 그 경로 위 오른쪽 클릭 메뉴 맨 위에 둔다(2026-12-10 사용자 답
 * 「경로 복사 · Finder 보기 자리」 1A). 오른쪽 클릭 때 마우스는 아직 경로 위에 있으므로 메뉴가 열릴 때 읽는다.
 */
export type HoveredTerminalFileLink = {
  /** 어느 칸의 경로인지. 다른 칸에서 오른쪽 클릭하면 쓰지 않는다. */
  owner: object
  filePath: string
  line: number | null
  column: number | null
  deps: TerminalFileLinkActionDeps
  /** 칸의 셸이 도는 곳. 이 맥 파일일 때만 Finder 보기를 붙인다. */
  sourceOwner?: HttpLinkSourceOwner
}

let hovered: HoveredTerminalFileLink | null = null

export function setHoveredTerminalFileLink(link: HoveredTerminalFileLink): void {
  hovered = link
}

export function clearHoveredTerminalFileLink(owner: object, filePath: string): void {
  if (hovered && hovered.owner === owner && hovered.filePath === filePath) {
    hovered = null
  }
}

export function getHoveredTerminalFileLink(owner: object | null): HoveredTerminalFileLink | null {
  return owner && hovered?.owner === owner ? hovered : null
}

/**
 * 메뉴가 열린 순간의 경로(메뉴 맨 위 경로 복사 · Finder 보기 · Prompt 안에서 열기에 씀).
 * 열린 순간에만 읽는다: 마우스가 메뉴로 옮겨 가면 경로를 떠나 잊히기 때문이다.
 */
export function useMenuFileLink(
  open: boolean,
  resolvePane: () => object | null | undefined
): HoveredTerminalFileLink | null {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (open ? getHoveredTerminalFileLink(resolvePane() ?? null) : null), [open])
}
