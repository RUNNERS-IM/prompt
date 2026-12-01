import { expect, it } from 'vitest'
import { getDefaultSettings } from './constants'

it('keeps the experimental chat view off for a new profile', () => {
  expect(getDefaultSettings('/fixture').experimentalNativeChat).toBe(false)
})
