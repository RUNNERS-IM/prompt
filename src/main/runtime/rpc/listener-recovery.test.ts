import { once } from 'node:events'
import { mkdtempSync, rmSync, statSync, unlinkSync } from 'node:fs'
import { createConnection, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import WebSocket, { type WebSocketServer } from 'ws'
import { UnixSocketTransport } from './unix-socket-transport'
import { WebSocketTransport } from './ws-transport'

async function connect(endpoint: string | number): Promise<void> {
  const socket =
    typeof endpoint === 'string'
      ? createConnection(endpoint)
      : createConnection(endpoint, '127.0.0.1')
  try {
    await once(socket, 'connect')
  } finally {
    socket.destroy()
  }
}

it.runIf(process.platform !== 'win32')(
  'restores a closed or unlinked local listener with private permissions',
  async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rpc-'))
    const endpoint = join(dir, 'rpc.sock')
    const local = new UnixSocketTransport({ endpoint, kind: 'unix' })
    try {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
      await local.start()
      const server = (local as unknown as { server: Server }).server
      const opened = once(server, 'listening')
      server.close()
      await opened
      await connect(endpoint)
      const rebound = once(server, 'listening')
      unlinkSync(endpoint)
      await vi.advanceTimersByTimeAsync(11000)
      await rebound
      await connect(endpoint)
      expect(statSync(endpoint).mode & 0o777).toBe(0o600)
    } finally {
      await local.stop()
      vi.useRealTimers()
      rmSync(dir, { recursive: true, force: true })
    }
  }
)

it('reuses the actual websocket port and cancels recovery on stop', async () => {
  const transport = new WebSocketTransport({ host: '127.0.0.1', port: 0 })
  await transport.start()
  const server = (transport as unknown as { httpServer: Server }).httpServer
  const port = transport.resolvedPort
  try {
    const opened = once(server, 'listening')
    server.close()
    await opened
    await connect(port)
    server.emit('error', Object.assign(new Error('listener fault'), { code: 'EIO' }))
    await once(server, 'listening')
    await connect(port)
  } finally {
    await transport.stop()
  }
  expect(server.listening).toBe(false)
})

it('reattaches websocket upgrades without moving an open HTTP listener', async () => {
  const transport = new WebSocketTransport({ host: '127.0.0.1', port: 0 })
  await transport.start()
  try {
    const wss = (transport as unknown as { wss: WebSocketServer }).wss
    const closed = once(wss, 'close')
    wss.close()
    await closed
    const ws = new WebSocket(`ws://127.0.0.1:${transport.resolvedPort}`)
    try {
      await once(ws, 'open')
    } finally {
      ws.terminate()
    }
  } finally {
    await transport.stop()
  }
})
