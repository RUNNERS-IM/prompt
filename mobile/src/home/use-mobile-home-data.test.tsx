import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, expect, it, vi } from 'vitest'
import { useMobileHomeData } from './use-mobile-home-data'

const { loadHostCatalog, router } = vi.hoisted(() => ({
  loadHostCatalog: vi.fn(),
  router: { replace: vi.fn() }
}))
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react')
  return {
    useRouter: () => router,
    useFocusEffect: (callback: () => void | (() => void)) => useEffect(callback, [callback])
  }
})
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null }
}))
vi.mock('../components/AccountUsage', () => ({ hasRenderableUsage: () => false }))
vi.mock('../cache/home-snapshot-cache', () => ({
  loadHomeSnapshot: async () => null,
  saveHomeSnapshot: vi.fn()
}))
vi.mock('../cache/worktree-cache', () => ({
  getCachedWorktrees: () => null,
  setCachedWorktrees: vi.fn()
}))
vi.mock('../onboarding/mobile-onboarding-plan', () => ({
  loadMobileOnboardingSteps: async () => [],
  mobileOnboardingDestination: vi.fn()
}))
vi.mock('../transport/host-store', () => ({ loadHostCatalog }))
vi.mock('../worktree/home-host-worktree-fetch', () => ({ fetchHomeHostWorktreeInfo: vi.fn() }))
vi.mock('./use-mobile-home-host-connections', () => {
  const connections = { allClients: [], hostStates: {} }
  return { useMobileHomeHostConnections: () => connections }
})

let renderer: ReactTestRenderer
let data: ReturnType<typeof useMobileHomeData>

function Probe() {
  data = useMobileHomeData()
  return null
}

afterEach(async () => {
  await act(async () => renderer?.unmount())
  vi.restoreAllMocks()
})

it('waits for the catalog, reports a read failure, and retries successfully', async () => {
  const initial = Promise.withResolvers<[]>()
  const retry = Promise.withResolvers<[]>()
  loadHostCatalog.mockReturnValueOnce(initial.promise).mockReturnValueOnce(retry.promise)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  await act(async () => {
    renderer = create(<Probe />)
  })
  expect(data.hostCatalogStatus).toBe('loading')
  await act(async () => initial.reject(new Error('storage unavailable')))
  expect(data.hostCatalogStatus).toBe('failed')
  await act(async () => data.retryHostCatalog())
  expect(data.hostCatalogStatus).toBe('loading')
  await act(async () => retry.resolve([]))
  expect(data.hostCatalogStatus).toBe('ready')
  expect(data.hostCatalog).toEqual([])
})
