// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AUTO_UPDATED_NOTICE_AUTO_DISMISS_MS,
  PromptAutoUpdatedNoticeCard
} from './PromptAutoUpdatedNoticeCard'

const dismissAutoUpdatedNotice = vi.fn(() => Promise.resolve())

beforeEach(() => {
  vi.useFakeTimers()
  dismissAutoUpdatedNotice.mockClear()
  ;(window as unknown as { api: unknown }).api = {
    updater: {
      getAutoUpdatedNotice: () =>
        Promise.resolve({ version: '2.6.121901', releaseUrl: 'https://example.com/r' }),
      dismissAutoUpdatedNotice
    }
  }
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

async function renderCard(): Promise<void> {
  render(<PromptAutoUpdatedNoticeCard />)
  await act(async () => {
    await Promise.resolve()
  })
}

describe('PromptAutoUpdatedNoticeCard', () => {
  it('closes by itself after the timeout and does not show again', async () => {
    await renderCard()
    expect(screen.getByRole('status')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(AUTO_UPDATED_NOTICE_AUTO_DISMISS_MS)
    })
    expect(screen.queryByRole('status')).toBeNull()
    expect(dismissAutoUpdatedNotice).toHaveBeenCalledOnce()
  })

  it('waits while the pointer is over the card', async () => {
    await renderCard()
    const card = screen.getByRole('status')
    fireEvent.mouseEnter(card)
    act(() => {
      vi.advanceTimersByTime(AUTO_UPDATED_NOTICE_AUTO_DISMISS_MS * 2)
    })
    expect(screen.queryByRole('status')).toBeTruthy()
    fireEvent.mouseLeave(card)
    act(() => {
      vi.advanceTimersByTime(AUTO_UPDATED_NOTICE_AUTO_DISMISS_MS)
    })
    expect(screen.queryByRole('status')).toBeNull()
  })
})
