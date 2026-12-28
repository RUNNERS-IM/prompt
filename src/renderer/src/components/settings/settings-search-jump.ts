import { watchForSettingsDeepLinkTarget } from './settings-deep-link-target-watcher'
import { SETTINGS_TARGET_HIGHLIGHT_MS } from './settings-navigation-foundations'
import { rankSettingsSearchItems, type SettingsSearchEntry } from './settings-search'

export function findSettingsSearchRow(
  pane: HTMLElement,
  query: string,
  entries: readonly SettingsSearchEntry[]
): HTMLElement | null {
  const best = rankSettingsSearchItems(query, entries, (entry) => entry)[0]?.item
  if (best?.targetSectionId) {
    const id = CSS.escape(best.targetSectionId)
    const linked = pane.querySelector<HTMLElement>(`[data-settings-section="${id}"], [id="${id}"]`)
    if (linked) {
      return linked
    }
  }
  const rows = Array.from(
    pane.querySelectorAll<HTMLElement>(
      '[data-settings-search-title], [data-prompt-settings-row], [data-prompt-group-title], [data-settings-section], label, h3'
    )
  ).filter((row) => !row.closest('[hidden]'))
  const match = rankSettingsSearchItems(query, rows, (row) => ({
    title: row.dataset.settingsSearchTitle || row.textContent || '',
    description: row.dataset.settingsSearchDescription,
    keywords: [row.dataset.settingsSearchKeywords ?? '']
  }))[0]?.item
  return match?.closest<HTMLElement>('[data-prompt-settings-row]') ?? match ?? null
}

// 검색어가 지워져 칸이 다시 그려진 다음에 찾는다. 늦게 뜨는 줄도 같은 방식으로 기다린다.
export function jumpToSettingsSearchRow(
  root: HTMLElement,
  sectionId: string,
  query: string,
  entries: readonly SettingsSearchEntry[]
): () => void {
  const find = (): HTMLElement | null => {
    const pane = root.querySelector<HTMLElement>(
      `[data-settings-section="${CSS.escape(sectionId)}"]`
    )
    return pane && findSettingsSearchRow(pane, query, entries)
  }
  let row: HTMLElement | null = null
  let timer: number | undefined
  const clear = (): void => {
    row?.removeAttribute('data-settings-search-hit')
    window.clearTimeout(timer)
  }
  const reveal = (): void => {
    row = find()
    if (!row) {
      return
    }
    row.scrollIntoView({ block: 'center', inline: 'nearest' })
    row.dataset.settingsSearchHit = ''
    timer = window.setTimeout(clear, SETTINGS_TARGET_HIGHLIGHT_MS)
  }
  const frame = requestAnimationFrame(() => {
    if (find()) {
      reveal()
      return
    }
    watch = watchForSettingsDeepLinkTarget({
      root,
      isTargetPresent: () => find() !== null,
      onTargetPresent: reveal
    })
  })
  let watch: ReturnType<typeof watchForSettingsDeepLinkTarget> | undefined
  return () => {
    cancelAnimationFrame(frame)
    watch?.cancel()
    clear()
  }
}
