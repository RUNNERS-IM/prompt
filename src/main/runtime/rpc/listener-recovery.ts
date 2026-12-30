import { lstatSync } from 'node:fs'
import { createConnection, type Server, type Socket } from 'node:net'
import { startSpan } from '../../observability/tracer'

type Address = { path: string; pipe: boolean } | { host: string; port: number }

export function traceListener(event: string, source: string, reason: string): void {
  try {
    startSpan(`runtime.listener.${event}`, { attributes: { source, reason } }).end()
  } catch {
    // Diagnostics must never block listener recovery or app exit.
  }
}

// Reuse the exact bound endpoint and the original handlers. A new port would invalidate
// published metadata and a fresh WS dispatch would lose the pairing state.
export function watchListener(server: Server, address: Address, onBound: () => void): () => void {
  const source = 'path' in address ? 'local' : 'websocket'
  let stopped = false
  let binding = false
  let probe: Socket | undefined
  let refused = false
  let retry: ReturnType<typeof setTimeout> | undefined
  let delay = 250
  const schedule = (reason: string): void => {
    if (stopped || retry) {
      return
    }
    traceListener('lost', source, reason)
    retry = setTimeout(reopen, delay)
    retry.unref()
    delay = Math.min(delay * 2, 10000)
  }
  const onError = (error: NodeJS.ErrnoException): void => {
    binding = false
    schedule(error.code ?? 'error')
  }
  const onClose = (): void => {
    if (!server.listening && !binding) {
      schedule('close')
    }
  }
  const onListening = (): void => {
    binding = false
    refused = false
    if (stopped) {
      server.close()
      return
    }
    try {
      onBound()
      delay = 250
      traceListener('restored', source, 'listening')
    } catch {
      server.close()
      schedule('permissions')
    }
  }
  function reopen(): void {
    retry = undefined
    if (stopped || binding) {
      return
    }
    try {
      if (server.listening) {
        if ('path' in address && !address.pipe) {
          // A replacement path may belong to another process. Never unlink it.
          if (!refused && lstatSync(address.path, { throwIfNoEntry: false })) {
            return
          }
        }
        server.close()
      }
      binding = true
      server.listen(address)
    } catch (error) {
      onError(error as NodeJS.ErrnoException)
    }
  }
  server.on('close', onClose)
  server.on('error', onError)
  server.on('listening', onListening)
  const timer = setInterval(() => {
    if (binding || retry || probe) {
      return
    }
    if (!server.listening) {
      schedule('not-listening')
    } else if ('path' in address && !address.pipe) {
      try {
        if (!lstatSync(address.path, { throwIfNoEntry: false })) {
          schedule('missing-path')
        } else {
          // A retained handle can still report listening after the kernel refuses connections.
          const client = createConnection(address.path)
          probe = client
          client.unref()
          client.setTimeout(2000, () => client.destroy())
          client.once('connect', () => client.destroy())
          client.once('close', () => {
            probe = undefined
          })
          client.once('error', (error: NodeJS.ErrnoException) => {
            if (error.code === 'ECONNREFUSED' || error.code === 'ENOENT') {
              refused = error.code === 'ECONNREFUSED'
              schedule(error.code)
            }
          })
        }
      } catch {
        traceListener('check-failed', source, 'stat')
      }
    }
  }, 10000)
  timer.unref()
  return () => {
    stopped = true
    probe?.destroy()
    clearInterval(timer)
    clearTimeout(retry)
    server.off('close', onClose)
    if (!binding) {
      server.off('listening', onListening)
      server.off('error', onError)
    }
  }
}
