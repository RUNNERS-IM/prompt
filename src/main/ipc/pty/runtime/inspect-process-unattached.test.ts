import { beforeEach, expect, it, vi } from 'vitest'

const { inspectPtyProviderProcess, provider } = vi.hoisted(() => ({
  inspectPtyProviderProcess: vi.fn(async () => ({
    foregroundProcess: null,
    hasChildProcesses: true,
    freshInputAgent: 'claude'
  })),
  provider: {}
}))

vi.mock('electron', () => ({ app: { getPath: vi.fn(() => '/tmp') } }))
vi.mock('../provider/registry', () => ({
  getProviderForPty: vi.fn(() => provider),
  localProvider: provider,
  resolvePtyExecutionHost: vi.fn()
}))
vi.mock('../../../providers/pty-process-inspection', () => ({ inspectPtyProviderProcess }))

import { inspectProcessFromRuntimeController } from './operations'

beforeEach(() => inspectPtyProviderProcess.mockClear())

it('lets the input-agent check reach a session no window has reattached', async () => {
  await inspectProcessFromRuntimeController('pty-1', { freshInputAgent: true })
  expect(inspectPtyProviderProcess).toHaveBeenCalledWith(provider, 'pty-1', {
    freshInputAgent: true,
    includeUnattached: true
  })
})

it('keeps other inspections limited to attached sessions', async () => {
  await inspectProcessFromRuntimeController('pty-1', { expectedIncarnationId: 'inc' })
  expect(inspectPtyProviderProcess).toHaveBeenCalledWith(provider, 'pty-1', {
    expectedIncarnationId: 'inc'
  })
})
