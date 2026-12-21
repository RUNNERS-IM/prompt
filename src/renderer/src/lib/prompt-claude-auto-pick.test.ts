import { describe, expect, it, vi } from 'vitest'
import type { ClaudeRateLimitAccountsState } from '../../../shared/managed-account-types'
import type { ProviderRateLimits } from '../../../shared/rate-limit-types'

vi.mock('@/store', () => ({ useAppStore: { getState: () => ({}) } }))
vi.mock('sonner', () => ({ toast: { info: vi.fn() } }))

const { runClaudeAutoPick } = await import('./prompt-claude-auto-pick')

const NOW = 1_000_000
const HOUR = 3_600_000

const account = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  email: `${id}@example.com`,
  managedAuthRuntime: 'host' as const,
  wslDistro: null,
  authMethod: 'subscription-oauth' as const,
  createdAt: 1,
  updatedAt: 1,
  lastAuthenticatedAt: 1,
  ...extra
})

function roster(activeId: string, ...accounts: ReturnType<typeof account>[]) {
  return {
    accounts,
    activeAccountId: activeId,
    activeAccountIdsByRuntime: { host: activeId, wsl: {} }
  } as ClaudeRateLimitAccountsState
}

function limits(weekly: number, weeklyResetIn: number): ProviderRateLimits {
  return {
    provider: 'claude',
    session: { usedPercent: 10, windowMinutes: 300, resetsAt: NOW + HOUR, resetDescription: null },
    weekly: {
      usedPercent: weekly,
      windowMinutes: 10080,
      resetsAt: NOW + weeklyResetIn,
      resetDescription: null
    },
    updatedAt: NOW,
    error: null,
    status: 'ok'
  }
}

describe('runClaudeAutoPick', () => {
  it('does not switch to an account that needs a sign-in', async () => {
    const select = vi.fn()
    const picked = await runClaudeAutoPick({
      listAccounts: async () => roster('a', account('a'), account('b', { needsSignIn: true })),
      select,
      readUsage: () => ({
        active: limits(100, 6 * 24 * HOUR),
        inactive: [
          { accountId: 'b', rateLimits: limits(70, 3 * HOUR), updatedAt: NOW, isFetching: false }
        ]
      }),
      onSwitched: vi.fn(),
      now: () => NOW
    })

    expect(picked).toBeNull()
    expect(select).not.toHaveBeenCalled()
  })

  // 2026-12-21 사용자 답 1A: 쉬게 둔 계정은 한도에 걸려 저절로 바꿀 때 고르지 않는다.
  it('skips a paused account and takes the next one with room', async () => {
    const select = vi.fn(async () => roster('c', account('a'), account('b'), account('c')))
    const picked = await runClaudeAutoPick(
      {
        listAccounts: async () => roster('a', account('a'), account('b'), account('c')),
        select,
        readUsage: () => ({
          active: limits(100, 6 * 24 * HOUR),
          inactive: [
            { accountId: 'b', rateLimits: limits(10, 2 * HOUR), updatedAt: NOW, isFetching: false },
            { accountId: 'c', rateLimits: limits(10, 3 * HOUR), updatedAt: NOW, isFetching: false }
          ]
        }),
        onSwitched: vi.fn(),
        now: () => NOW
      },
      { pausedAccountIds: new Set(['b']) }
    )

    expect(picked).toEqual({ accountId: 'c', rescued: true })
  })

  it('stays put when the only account with room is paused', async () => {
    const select = vi.fn()
    const onAllFull = vi.fn()
    const picked = await runClaudeAutoPick(
      {
        listAccounts: async () => roster('a', account('a'), account('b')),
        select,
        readUsage: () => ({
          active: limits(100, 6 * 24 * HOUR),
          inactive: [
            { accountId: 'b', rateLimits: limits(10, 2 * HOUR), updatedAt: NOW, isFetching: false }
          ]
        }),
        onSwitched: vi.fn(),
        onAllFull,
        now: () => NOW
      },
      { pausedAccountIds: new Set(['b']) }
    )

    expect(picked).toBeNull()
    expect(select).not.toHaveBeenCalled()
    expect(onAllFull).toHaveBeenCalled()
  })

  describe('rescue when the current account is full', () => {
    const usage = (activeWeekly: number) => () => ({
      active: limits(activeWeekly, 6 * 24 * HOUR),
      inactive: [
        { accountId: 'b', rateLimits: limits(40, 5 * 24 * HOUR), updatedAt: NOW, isFetching: false }
      ]
    })

    it('stays on an account that still has room, even when another resets sooner', async () => {
      const select = vi.fn()
      const picked = await runClaudeAutoPick({
        listAccounts: async () => roster('a', account('a'), account('b')),
        select,
        readUsage: usage(60),
        onSwitched: vi.fn(),
        now: () => NOW
      })

      expect(picked).toBeNull()
      expect(select).not.toHaveBeenCalled()
    })

    it('moves off a full account to one with room and marks it as a rescue', async () => {
      const before = roster('a', account('a'), account('b'))
      const after = roster('b', account('a'), account('b'))
      const onSwitched = vi.fn()
      const picked = await runClaudeAutoPick({
        listAccounts: async () => before,
        select: vi.fn(async () => after),
        readUsage: usage(100),
        onSwitched,
        now: () => NOW
      })

      expect(picked).toEqual({ accountId: 'b', rescued: true })
      expect(onSwitched).toHaveBeenCalledWith(before, after, true)
    })

    it('trusts a session stopped at its limit before the usage reading shows 100%', async () => {
      const after = roster('b', account('a'), account('b'))
      const picked = await runClaudeAutoPick(
        {
          listAccounts: async () => roster('a', account('a'), account('b')),
          select: vi.fn(async () => after),
          readUsage: usage(97),
          onSwitched: vi.fn(),
          now: () => NOW
        },
        { currentReportedFull: true }
      )

      expect(picked).toEqual({ accountId: 'b', rescued: true })
    })

    it('ignores a limit reported by a session still running on the previous account', async () => {
      const select = vi.fn()
      const reportedOnCurrent = vi.fn(() => false)
      const picked = await runClaudeAutoPick(
        {
          listAccounts: async () => roster('a', account('a'), account('b')),
          select,
          readUsage: usage(97),
          onSwitched: vi.fn(),
          now: () => NOW
        },
        { currentReportedFull: true, reportedOnCurrent }
      )

      expect(reportedOnCurrent).toHaveBeenCalledWith(expect.anything(), 'a')
      expect(picked).toBeNull()
      expect(select).not.toHaveBeenCalled()
    })

    it('still moves when the usage reading itself shows the current account full', async () => {
      const after = roster('b', account('a'), account('b'))
      const picked = await runClaudeAutoPick(
        {
          listAccounts: async () => roster('a', account('a'), account('b')),
          select: vi.fn(async () => after),
          readUsage: usage(100),
          onSwitched: vi.fn(),
          now: () => NOW
        },
        { currentReportedFull: true, reportedOnCurrent: () => false }
      )

      expect(picked).toEqual({ accountId: 'b', rescued: true })
    })

    it('stays put when every other account is full too', async () => {
      const select = vi.fn()
      const picked = await runClaudeAutoPick(
        {
          listAccounts: async () => roster('a', account('a'), account('b')),
          select,
          readUsage: () => ({
            active: limits(100, 6 * 24 * HOUR),
            inactive: [
              {
                accountId: 'b',
                rateLimits: limits(100, 5 * 24 * HOUR),
                updatedAt: NOW,
                isFetching: false
              }
            ]
          }),
          onSwitched: vi.fn(),
          now: () => NOW
        },
        { currentReportedFull: true }
      )

      expect(picked).toBeNull()
      expect(select).not.toHaveBeenCalled()
    })
  })

  it('moves to an available account even if the full account resets first', async () => {
    const after = roster('b', account('a'), account('b'))
    const picked = await runClaudeAutoPick(
      {
        listAccounts: async () => roster('a', account('a'), account('b')),
        select: vi.fn(async () => after),
        readUsage: () => ({
          active: limits(50, 2 * HOUR),
          inactive: [
            {
              accountId: 'b',
              rateLimits: limits(40, 5 * 24 * HOUR),
              updatedAt: NOW,
              isFetching: false
            }
          ]
        }),
        onSwitched: vi.fn(),
        now: () => NOW
      },
      { currentReportedFull: true }
    )

    expect(picked).toEqual({ accountId: 'b', rescued: true })
  })

  describe('every account full', () => {
    it('reports when the first full account frees up, and does not switch', async () => {
      const onAllFull = vi.fn()
      const select = vi.fn()
      const picked = await runClaudeAutoPick(
        {
          listAccounts: async () => roster('a', account('a'), account('b')),
          select,
          readUsage: () => ({
            active: limits(100, 6 * HOUR),
            inactive: [
              {
                accountId: 'b',
                rateLimits: limits(100, 2 * HOUR),
                updatedAt: NOW,
                isFetching: false
              }
            ]
          }),
          onSwitched: vi.fn(),
          now: () => NOW,
          onAllFull
        },
        { currentReportedFull: true }
      )

      expect(picked).toBeNull()
      expect(select).not.toHaveBeenCalled()
      expect(onAllFull).toHaveBeenCalledWith(NOW + 2 * HOUR)
    })

    it('says nothing when another account still has room', async () => {
      const onAllFull = vi.fn()
      await runClaudeAutoPick({
        listAccounts: async () => roster('a', account('a'), account('b')),
        select: vi.fn(async () => roster('b', account('a'), account('b'))),
        readUsage: () => ({
          active: limits(100, 6 * HOUR),
          inactive: [
            {
              accountId: 'b',
              rateLimits: limits(40, 2 * HOUR),
              updatedAt: NOW,
              isFetching: false
            }
          ]
        }),
        onSwitched: vi.fn(),
        now: () => NOW,
        onAllFull
      })

      expect(onAllFull).not.toHaveBeenCalled()
    })

    it('moves a System default session stopped at its limit to a saved account with room', async () => {
      const state = {
        ...roster('a', account('a')),
        activeAccountId: null,
        activeAccountIdsByRuntime: { host: null, wsl: {} }
      } as ClaudeRateLimitAccountsState
      const select = vi.fn(async () => roster('a', account('a')))
      const picked = await runClaudeAutoPick(
        {
          listAccounts: async () => state,
          select,
          readUsage: () => ({
            active: limits(100, 6 * HOUR),
            inactive: [
              {
                accountId: 'a',
                rateLimits: limits(30, 2 * HOUR),
                updatedAt: NOW,
                isFetching: false
              }
            ]
          }),
          onSwitched: vi.fn(),
          now: () => NOW
        },
        { currentReportedFull: true }
      )

      expect(picked).toEqual({ accountId: 'a', rescued: true })
      expect(select).toHaveBeenCalledWith('a', NOW)
    })
  })

  describe('로그인 확인', () => {
    const run = (entry: Record<string, unknown>) => {
      const select = vi.fn(async () => roster('b', account('a'), account('b')))
      const onAllFull = vi.fn()
      return {
        select,
        onAllFull,
        result: runClaudeAutoPick(
          {
            listAccounts: async () => roster('a', account('a'), account('b')),
            select,
            readUsage: () => ({
              active: limits(100, 6 * HOUR),
              inactive: [
                {
                  accountId: 'b',
                  rateLimits: limits(30, 2 * HOUR),
                  updatedAt: NOW,
                  isFetching: false,
                  ...entry
                }
              ]
            }),
            onSwitched: vi.fn(),
            now: () => NOW,
            onAllFull
          },
          { currentReportedFull: true }
        )
      }
    }

    it('사용량을 오래전에 읽은 계정으로는 바꾸지 않는다', async () => {
      const { select, result } = run({ updatedAt: NOW - 11 * 60_000 })
      expect(await result).toBeNull()
      expect(select).not.toHaveBeenCalled()
    })

    it('사용량을 읽다 오류가 난 계정으로는 바꾸지 않는다', async () => {
      const { select, result } = run({
        rateLimits: { ...limits(30, 2 * HOUR), error: 'unauthorized', status: 'error' }
      })
      expect(await result).toBeNull()
      expect(select).not.toHaveBeenCalled()
    })

    it('방금 읽은 계정으로 바꾸고 읽은 시각을 넘긴다', async () => {
      const { select, result } = run({ updatedAt: NOW - 60_000 })
      expect(await result).toEqual({ accountId: 'b', rescued: true })
      expect(select).toHaveBeenCalledWith('b', NOW - 60_000)
    })
  })
})
