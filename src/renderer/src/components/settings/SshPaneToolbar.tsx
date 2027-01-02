import { useEffect, useRef, useState } from 'react'
import {
  Loader2,
  MoreHorizontal,
  PlugZap,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X
} from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { PROMPT_SIMPLE_SETTINGS } from '@/lib/prompt-hidden-settings'
import { ImeInput } from '@/lib/ime-text-field'
import { Button } from '../ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '../ui/dropdown-menu'

export function SshHostsHeaderActions({
  syncing,
  hostCount,
  onSync,
  onAdd,
  onRestoreRemoved
}: {
  syncing: boolean
  /** 목록 호스트 수. 바뀌면(지우기 · 되살리기) 지운 호스트 수를 다시 읽는다. */
  hostCount?: number
  onSync: () => void
  onAdd: () => void
  onRestoreRemoved: () => void
}): React.JSX.Element {
  // Read ssh/config only on menu opening; null means the count is loading.
  const [removedCount, setRemovedCount] = useState<number | null>(null)
  // Reject stale reads from quick close/reopen cycles.
  const requestRef = useRef(0)
  const loadRemovedCount = (): void => {
    const request = ++requestRef.current
    // Prompt: 단추가 이 수로 보였다 숨었다 하므로 다시 읽는 동안에도 앞 수를 둔다.
    if (!PROMPT_SIMPLE_SETTINGS) {
      setRemovedCount(null)
    }
    const apply = (count: number): void => {
      if (request === requestRef.current) {
        setRemovedCount(count)
      }
    }
    window.api.ssh
      .listConfigHosts({ refresh: true })
      .then((result) => apply(result.hosts.filter((h) => h.previouslyRemoved).length))
      // Unreadable config must not block restore; its dialog explains the result.
      .catch(() => apply(-1))
  }
  // Prompt: 「···」 메뉴는 「지운 호스트 되살리기」 하나뿐이라 지운 호스트가 있을 때만 보인다(2027-01-02 답 4A).
  // 그래서 메뉴를 열 때가 아니라 처음 그릴 때와 동기화 · 호스트 수가 바뀔 때 수를 읽는다.
  useEffect(() => {
    if (PROMPT_SIMPLE_SETTINGS && !syncing) {
      loadRemovedCount()
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- loadRemovedCount 는 그릴 때마다 새로 만들어진다.
  }, [syncing, hostCount])
  const showMoreMenu = !PROMPT_SIMPLE_SETTINGS || (removedCount !== null && removedCount > 0)
  // An ellipsis promises a dialog, so only the enabled item carries one.
  const restoreLabel =
    removedCount === null
      ? translate(
          'auto.components.settings.SshPaneToolbar.restoreRemovedLoading',
          'Restore removed hosts'
        )
      : removedCount === 0
        ? translate(
            'auto.components.settings.SshPaneToolbar.restoreRemovedNone',
            'No removed hosts to restore'
          )
        : removedCount < 0
          ? translate(
              'auto.components.settings.SshPaneToolbar.restoreRemoved',
              'Restore removed hosts…'
            )
          : translate(
              'auto.components.settings.SshPaneToolbar.restoreRemovedCount',
              'Restore removed hosts ({{count}})…',
              { count: removedCount }
            )

  return (
    <>
      <Button variant="outline" size="sm" onClick={onSync} disabled={syncing}>
        {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
        {translate('auto.components.settings.SshPaneToolbar.sync', 'Sync ~/.ssh/config')}
      </Button>
      <Button variant="outline" size="sm" onClick={onAdd}>
        <Plus />
        {translate('auto.components.settings.SshPane.addHost', 'Add host')}
      </Button>
      {showMoreMenu ? (
        <DropdownMenu
          modal={false}
          onOpenChange={(open) => open && !PROMPT_SIMPLE_SETTINGS && loadRemovedCount()}
        >
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={translate(
                'auto.components.settings.SshPaneToolbar.more',
                'More SSH host actions'
              )}
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onSelect={onRestoreRemoved}
              disabled={syncing || removedCount === null || removedCount === 0}
            >
              <RotateCcw />
              {restoreLabel}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </>
  )
}

type SshHostsListToolbarProps = {
  totalCount: number
  visibleCount: number
  selectedCount: number
  allVisibleSelected: boolean
  showFilter: boolean
  filter: string
  busy: boolean
  testing: boolean
  /** Selected hosts a filter change hid and deselected. */
  hiddenDeselectedCount: number
  onFilterChange: (value: string) => void
  onSelectVisible: () => void
  onClearSelection: () => void
  onTestSelected: () => void
  onRemoveSelected: () => void
}

/** Keep filtering stable during selection; swap only fixed-slot bulk actions on the right. */
export function SshHostsListToolbar(props: SshHostsListToolbarProps): React.JSX.Element {
  const filtering = props.filter.trim() !== ''
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="min-w-48 flex-1">
        {props.showFilter ? (
          <SshHostFilterField value={props.filter} onChange={props.onFilterChange} />
        ) : (
          <span className="text-xs text-muted-foreground">
            {translate('auto.components.settings.SshPaneToolbar.hostCount', '{{count}} hosts', {
              count: props.totalCount,
              defaultValue_one: '{{count}} host'
            })}
          </span>
        )}
      </div>
      {props.selectedCount > 0 ? (
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <span className="mr-1 text-xs font-medium tabular-nums" aria-live="polite">
            {translate('auto.components.settings.SshPaneToolbar.selected', '{{count}} selected', {
              count: props.selectedCount
            })}
          </span>
          <Button
            variant="ghost"
            size="xs"
            onClick={props.onSelectVisible}
            disabled={props.allVisibleSelected}
          >
            {filtering
              ? translate(
                  'auto.components.settings.SshPaneToolbar.selectMatching',
                  'Select all {{count}} matching',
                  { count: props.visibleCount }
                )
              : translate(
                  'auto.components.settings.SshPaneToolbar.selectAll',
                  'Select all {{count}}',
                  { count: props.totalCount }
                )}
          </Button>
          <Button variant="ghost" size="xs" onClick={props.onClearSelection}>
            {translate('auto.components.settings.SshPaneToolbar.clear', 'Clear')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="ml-1"
            onClick={props.onTestSelected}
            disabled={props.busy || props.testing}
          >
            {props.testing ? <Loader2 className="animate-spin" /> : <PlugZap />}
            {translate('auto.components.settings.SshPaneToolbar.testSelected', 'Test')}
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={props.onRemoveSelected}
            disabled={props.busy}
          >
            <Trash2 />
            <span className="tabular-nums">
              {translate(
                'auto.components.settings.SshPaneToolbar.removeSelected',
                'Remove {{count}}',
                { count: props.selectedCount }
              )}
            </span>
          </Button>
        </div>
      ) : props.hiddenDeselectedCount > 0 ? (
        <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">
          {translate(
            'auto.components.settings.SshPaneToolbar.hiddenDeselected',
            '{{count}} hidden hosts deselected',
            {
              count: props.hiddenDeselectedCount,
              defaultValue_one: '{{count}} hidden host deselected'
            }
          )}
        </span>
      ) : null}
    </div>
  )
}

function SshHostFilterField({
  value,
  onChange
}: {
  value: string
  onChange: (value: string) => void
}): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null)
  const label = translate('auto.components.settings.SshPaneToolbar.filter', 'Filter hosts')
  // Wrap icon/input/clear together because Input’s fixed padding cannot host them; mirror its border/focus tokens.
  return (
    <div className="flex h-8 max-w-64 items-center gap-2 rounded-md border border-input px-2.5 shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30">
      <Search className="size-3.5 shrink-0 text-muted-foreground" />
      <ImeInput
        ref={inputRef}
        value={value}
        aria-label={label}
        placeholder={label}
        className="h-full min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground/60"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value !== '' && !event.nativeEvent.isComposing) {
            // First Escape clears the filter before selection or Settings can dismiss.
            event.preventDefault()
            event.stopPropagation()
            onChange('')
          }
        }}
      />
      {value !== '' ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="-mr-1.5"
          aria-label={translate(
            'auto.components.settings.SshPaneToolbar.clearFilter',
            'Clear filter'
          )}
          // Prevent clear-button focus because clearing unmounts it.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onChange('')
            inputRef.current?.focus()
          }}
        >
          <X />
        </Button>
      ) : null}
    </div>
  )
}
