import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: {} }))
import { getTrafficLightPosition } from './main-window-visual-lifecycle'

describe('위쪽 제목줄과 맥 창 단추의 가운데', () => {
  it.each([
    [1, 12],
    [1.1, 14],
    [0.9, 10]
  ])('배율 %s에서 단추 위치는 %s', (zoom, y) => {
    expect(getTrafficLightPosition(zoom)).toEqual({ x: 24, y })
    expect(Math.abs(y + 6 - 18 * zoom)).toBeLessThanOrEqual(0.5)
  })
})
