// Prompt: 같은 대화를 돌리는 창 · 터미널 없이 남은 같은 대화 탭을 사람 없이 정리한다.
// Why: 2026-12-24 m3-pro-1 사용자 「중복세션 제거 내가 하나하나 앞으로 안해도 되게 해주라... 팝업을 띄우던 알아서
// 정리하던」. 켠 뒤 3분, 그다음 10분마다 앱에 든 `prompt session dedupe` 를 돌린다. 쉬는 겹침과 터미널 없는 탭만
// 닫고, 일하는 중 · 입력칸에 글이 있어 남긴 창이 있으면 알림을 한 번 띄운다(같은 묶음은 다시 띄우지 않음).

import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Notification, app } from 'electron'
import { PROMPT_BLOCK_UPSTREAM_SERVICES } from '../../shared/prompt-upstream'

const FIRST_DELAY_MS = 3 * 60_000
const INTERVAL_MS = 10 * 60_000
const RUN_TIMEOUT_MS = 2 * 60_000

type SweepItem = { id: string; name: string; outcome: string; reason?: string }

/** 알림을 띄울 남긴 창: 닫을 차례였지만 일하는 중 · 글이 있어 남긴 것. */
export function heldDuplicates(items: readonly SweepItem[]): SweepItem[] {
  return items.filter(
    (item) => item.outcome === 'held' && (item.reason === 'busy' || item.reason === 'draft')
  )
}

export function parseSweepItems(stdout: string): SweepItem[] {
  try {
    const parsed: unknown = JSON.parse(stdout)
    const items = (parsed as { result?: { items?: unknown } })?.result?.items
    return Array.isArray(items) ? (items as SweepItem[]) : []
  } catch {
    return []
  }
}

let lastHeldKey = ''

function notifyHeld(items: readonly SweepItem[]): void {
  const held = heldDuplicates(items)
  const key = held
    .map((item) => item.id)
    .sort()
    .join(',')
  if (held.length === 0 || key === lastHeldKey || !Notification.isSupported()) {
    lastHeldKey = held.length === 0 ? '' : lastHeldKey
    return
  }
  lastHeldKey = key
  new Notification({
    title: 'Prompt',
    body: `같은 대화를 돌리는 창 ${held.length}개가 일하는 중이라 남겨 두었습니다: ${held
      .map((item) => item.name)
      .slice(0, 3)
      .join(', ')}`
  }).show()
}

function runSweep(cli: string): void {
  execFile(
    cli,
    ['session', 'dedupe', '--json'],
    { timeout: RUN_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 },
    (error, stdout) => {
      if (error) {
        console.warn(`[prompt-session-sweep] dedupe failed: ${error.message}`)
        return
      }
      const items = parseSweepItems(stdout)
      const closed = items.filter((item) => item.outcome === 'closed').length
      if (closed > 0) {
        console.info(`[prompt-session-sweep] closed ${closed} duplicate window(s) or tab(s)`)
      }
      notifyHeld(items)
    }
  )
}

/** 포장된 Prompt 에서만 돈다. 개발판 · 시험 · 서버 모드에서는 돌지 않는다. */
export function startPromptSessionSweep(): void {
  if (!PROMPT_BLOCK_UPSTREAM_SERVICES || !app.isPackaged || process.platform !== 'darwin') {
    return
  }
  const cli = join(process.resourcesPath, 'bin', 'prompt')
  if (!existsSync(cli)) {
    return
  }
  const first = setTimeout(() => {
    runSweep(cli)
    const timer = setInterval(() => runSweep(cli), INTERVAL_MS)
    timer.unref()
  }, FIRST_DELAY_MS)
  first.unref()
}
