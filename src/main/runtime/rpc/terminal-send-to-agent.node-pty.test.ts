import './unused-default-rpc-methods.test-fixture'
import { spawn } from 'node-pty'
import { describe, expect, it, vi } from 'vitest'
import { readFreshForegroundInputAgent } from '../../providers/fresh-foreground-input-agent'
import { stubRuntime } from './terminal-multiplex-test-harness'
import { OrcaRuntimeWithSerializeHeadlessTerminalBuffer } from '../terminal/output/headless-buffer-snapshot'
import { RpcDispatcher } from './dispatcher'
import { TERMINAL_SEND_METHODS } from './methods/terminal/terminal-send-method'

function recipient(inspectProcess: (ptyId: string) => Promise<unknown>) {
  const input = vi.fn<(text?: string) => void>()
  const leaf = { ptyId: 'pty-1' }
  const assertLiveForegroundInputAgent =
    OrcaRuntimeWithSerializeHeadlessTerminalBuffer.prototype.assertLiveForegroundInputAgent.bind({
      ptyController: { inspectProcess },
      resolveLiveLeafForHandle: () => leaf,
      getPtyLifecycleGeneration: () => 1
    })
  const send = vi.fn(async (_handle, action: { text?: string }, options) => {
    await options.beforeWrite?.(leaf.ptyId)
    input(action.text)
    return { handle: 'tab', accepted: true, bytesWritten: action.text?.length ?? 0 }
  })
  const runtime = stubRuntime({
    getDriver: () => ({ kind: 'idle' }),
    resolveLiveLeafForHandle: () => leaf,
    assertLiveForegroundInputAgent,
    sendTerminal: send
  })
  const dispatcher = new RpcDispatcher({ runtime, methods: TERMINAL_SEND_METHODS })
  const dispatch = (method = 'terminal.sendToAgent', options = {}) =>
    dispatcher.dispatch({
      id: 'request',
      authToken: 'test',
      method,
      params: { terminal: 'tab', text: 'PROMPT_SEND_GUARD_7f3a', ...options }
    })
  return { input, send, dispatch }
}

describe('guarded session send', () => {
  it('rejects shell, editor, missing proof and old cached agent name without writing', async () => {
    for (const inspection of [
      { freshInputAgent: 'zsh' },
      { freshInputAgent: 'vim' },
      { freshInputAgent: null },
      { foregroundProcess: 'claude' }
    ]) {
      const target = recipient(async () => inspection)
      await expect(
        target.dispatch(undefined, { enter: true, interrupt: true })
      ).resolves.toMatchObject({
        ok: false,
        error: { code: 'agent_not_running' }
      })
      expect(target.send).not.toHaveBeenCalled()
      expect(target.input).not.toHaveBeenCalled()
    }
  })

  it('checks again at the writer and allows a freshly confirmed agent', async () => {
    const inspect = vi.fn().mockResolvedValue({ freshInputAgent: 'claude' })
    const target = recipient(inspect)
    await expect(target.dispatch()).resolves.toMatchObject({ ok: true })
    expect(inspect).toHaveBeenCalledTimes(2)
    expect(target.input).toHaveBeenCalledOnce()
  })

  it('writes nothing when foreground changes after admission', async () => {
    const inspect = vi
      .fn()
      .mockResolvedValueOnce({ freshInputAgent: 'claude' })
      .mockResolvedValueOnce({ freshInputAgent: null })
    const target = recipient(inspect)
    await expect(target.dispatch()).resolves.toMatchObject({
      ok: false,
      error: { code: 'agent_not_running' }
    })
    expect(target.input).not.toHaveBeenCalled()
  })

  it('still permits terminal send without an agent', async () => {
    const inspect = vi.fn().mockResolvedValue({ freshInputAgent: null })
    const target = recipient(inspect)
    await expect(target.dispatch('terminal.send')).resolves.toMatchObject({ ok: true })
    expect(inspect).not.toHaveBeenCalled()
    expect(target.input).toHaveBeenCalledOnce()
  })

  it.skipIf(process.platform !== 'darwin')(
    'leaves a real zsh prompt free of rejected input',
    async () => {
      const shell = spawn('/bin/zsh', ['-f', '-i'], { name: 'xterm', cols: 80, rows: 24 })
      let output = ''
      let subscription: ReturnType<typeof shell.onData> | undefined
      try {
        await new Promise<void>((resolve) => {
          subscription = shell.onData((data) => {
            output += data
            resolve()
          })
        })
        const target = recipient(async (ptyId) => ({
          freshInputAgent: await readFreshForegroundInputAgent(shell.pid, ptyId, 'test-incarnation')
        }))
        target.input.mockImplementation((data) => shell.write(data ?? ''))
        await expect(target.dispatch(undefined, { enter: true })).resolves.toMatchObject({
          ok: false,
          error: { code: 'agent_not_running' }
        })
        expect(target.input).not.toHaveBeenCalled()
        expect(output).not.toContain('PROMPT_SEND_GUARD_7f3a')
      } finally {
        subscription?.dispose()
        shell.kill()
      }
    },
    10_000
  )
})
