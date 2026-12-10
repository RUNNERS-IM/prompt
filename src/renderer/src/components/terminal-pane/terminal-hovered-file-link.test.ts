import { describe, expect, it } from 'vitest'
import {
  clearHoveredTerminalFileLink,
  getHoveredTerminalFileLink,
  setHoveredTerminalFileLink
} from './terminal-hovered-file-link'

const deps = { worktreeId: 'w', worktreePath: '/repo' }

describe('경로 위 오른쪽 클릭 메뉴에 쓸 경로', () => {
  it('마우스가 올라간 칸에서만 돌려준다', () => {
    const pane = {}
    const other = {}
    setHoveredTerminalFileLink({ owner: pane, filePath: '/repo/a.ts', line: 3, column: null, deps })
    expect(getHoveredTerminalFileLink(pane)?.filePath).toBe('/repo/a.ts')
    expect(getHoveredTerminalFileLink(other)).toBeNull()
    expect(getHoveredTerminalFileLink(null)).toBeNull()
  })

  it('그 경로를 떠나면 잊고, 다른 경로를 떠난 것은 무시한다', () => {
    const pane = {}
    setHoveredTerminalFileLink({
      owner: pane,
      filePath: '/repo/b.ts',
      line: null,
      column: null,
      deps
    })
    clearHoveredTerminalFileLink(pane, '/repo/a.ts')
    expect(getHoveredTerminalFileLink(pane)?.filePath).toBe('/repo/b.ts')
    clearHoveredTerminalFileLink(pane, '/repo/b.ts')
    expect(getHoveredTerminalFileLink(pane)).toBeNull()
  })
})
