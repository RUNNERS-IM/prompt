import { app, ipcMain } from 'electron'
import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const events = new Set([
  'compositionstart',
  'compositionupdate',
  'compositionend',
  'beforeinput',
  'input',
  'focus',
  'blur',
  'refresh',
  'tab-focus',
  'window-focus',
  'outside-blur',
  'deferred',
  'handoff'
])
const limit = 1024 * 1024

export function registerTerminalImeLog(): void {
  if (process.platform !== 'darwin') {
    return
  }
  const dir = join(app.getPath('userData'), 'logs')
  const file = join(dir, 'terminal-ime.jsonl')
  let queued: string[] = []
  let writing = false
  let oldest = 0
  let bytes = 0
  async function flush() {
    if (writing) {
      return
    }
    writing = true
    try {
      await mkdir(dir, { recursive: true })
      const now = Date.now()
      const batch = queued.join('')
      queued = []
      if (!oldest || now - oldest >= 86400000 || bytes + batch.length > limit) {
        const existing = await readFile(file, 'utf8').catch(() => '')
        const kept = existing.split('\n').filter((line) => {
          try {
            return Number(JSON.parse(line).time) > now - 86400000
          } catch {
            return false
          }
        })
        let count = batch.length
        const lines: string[] = []
        for (const row of kept.toReversed()) {
          count += row.length + 1
          if (count > limit) {
            break
          }
          lines.push(row)
        }
        oldest = lines.length ? Number(JSON.parse(lines.at(-1)!).time) : now
        const output =
          lines
            .toReversed()
            .map((l) => `${l}\n`)
            .join('') + batch
        await writeFile(`${file}.tmp`, output, { mode: 0o600 })
        await rename(`${file}.tmp`, file)
        bytes = output.length
      } else {
        await appendFile(file, batch, { mode: 0o600 })
        bytes += batch.length
      }
    } catch {
      oldest = 0
    } finally {
      writing = false
    }
  }
  ipcMain.on(
    'terminal:ime-stats',
    (_, kind: unknown, length: unknown, jamo: unknown, composing: unknown, output: unknown) => {
      if (
        typeof kind !== 'string' ||
        !events.has(kind) ||
        typeof length !== 'number' ||
        !Number.isSafeInteger(length) ||
        queued.length >= 512
      ) {
        return
      }
      queued.push(
        `${JSON.stringify({ time: Date.now(), kind, length, jamo: jamo === true, composing: composing === true, interrupted: kind === 'blur' && composing === true, output: output === true })}\n`
      )
    }
  )
  const timer = setInterval(() => {
    if (queued.length || Date.now() - oldest >= 86400000) {
      void flush()
    }
  }, 1000)
  timer.unref()
  app.once('before-quit', () => clearInterval(timer))
}
