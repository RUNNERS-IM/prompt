import { readStartupFailures } from '../../main/launch-failures/startup-log'
import type { CommandHandler } from '../dispatch'
import { emptyListText } from '../command-tree/prompt-output'
import { resolveLaunchUserDataPath } from '../runtime/launch-user-data-path'
import { RuntimeClientError } from '../runtime/types'

const DAY_MS = 24 * 60 * 60 * 1000

const reasons = {
  'command-missing': '명령을 찾지 못함',
  'never-started': '2분 동안 시작하지 못함',
  'exited-early': '시작 직후 셸로 돌아옴'
}

export function parseLaunchFailureSince(raw: string | boolean | undefined, now: number): number {
  if (raw === undefined) {
    return now - 30 * DAY_MS
  }
  const match = typeof raw === 'string' ? /^(\d+)(m|h|d|w)$/.exec(raw) : null
  const units: Record<string, number> = { m: 60_000, h: 3_600_000, d: DAY_MS, w: 7 * DAY_MS }
  const elapsed = match && Number(match[1]) * units[match[2]]
  if (!elapsed || !Number.isSafeInteger(elapsed)) {
    throw new RuntimeClientError(
      'invalid_argument',
      '--since에 30m, 12h, 7d, 2w 같은 기간을 입력해 주세요.'
    )
  }
  return Math.max(now - elapsed, now - 30 * DAY_MS)
}

export const listSessionLaunchFailures: CommandHandler = async ({ flags, json }) => {
  const since = parseLaunchFailureSince(flags.get('since'), Date.now())
  const items = readStartupFailures(resolveLaunchUserDataPath(), since).reverse()
  if (json) {
    console.log(JSON.stringify({ ok: true, result: { items } }, null, 2))
    return
  }
  if (!items.length) {
    console.log(emptyListText())
    return
  }
  for (const item of items) {
    console.log(
      [
        new Date(item.at).toISOString(),
        item.agent,
        item.tabName,
        reasons[item.reason],
        item.sessionId
      ].join('  ')
    )
  }
}
