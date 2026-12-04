import { describe, expect, it } from 'vitest'
import {
  MIN_TERMINAL_LINE_HEIGHT,
  normalizeTerminalLineHeight
} from './terminal-line-height-settings'

describe('normalizeTerminalLineHeight', () => {
  it.each([
    [undefined, 1.3],
    [Number.NaN, 1.3],
    [0.85, MIN_TERMINAL_LINE_HEIGHT],
    [1, 1],
    [1.5, 1.5],
    [3, 3],
    [4, 3]
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizeTerminalLineHeight(input)).toBe(expected)
  })
})
