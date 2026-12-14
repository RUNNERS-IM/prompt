import { Copy, FileText, FolderOpen } from 'lucide-react'
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut
} from '@/components/ui/dropdown-menu'
import { translate } from '@/i18n/i18n'
import { isMacUserAgent } from './pane-helpers'
import { buildFileLinkActions } from './terminal-file-link-actions'
import { openDetectedFilePath } from './terminal-file-open-routing'
import type { HoveredTerminalFileLink } from './terminal-hovered-file-link'

/** 경로 위 오른쪽 클릭 때 맨 위에 붙는 세 줄(2026-12-10 사용자 답 「경로 복사 · Finder 보기 자리」 1A). */
export function TerminalFileLinkMenuItems({
  link
}: {
  link: HoveredTerminalFileLink
}): React.JSX.Element {
  const actions = buildFileLinkActions(
    link.filePath,
    link.line,
    link.column,
    link.deps,
    link.sourceOwner
  )
  const reveal = actions.secondaryActions?.find((row) => 'external' in row && row.external)
  const isWorkspace = actions.kind === 'workspace'
  return (
    <>
      <DropdownMenuItem
        onSelect={() => {
          void window.api.ui.writeClipboardText(actions.destination)
        }}
      >
        <Copy />
        {translate('auto.components.tab.bar.EditorFileTabContextMenu.5b85754786', 'Copy Path')}
      </DropdownMenuItem>
      {reveal ? (
        <DropdownMenuItem onSelect={() => reveal.run()}>
          <FolderOpen />
          {reveal.label}
        </DropdownMenuItem>
      ) : null}
      {isWorkspace ? null : (
        <DropdownMenuItem
          onSelect={() => openDetectedFilePath(link.filePath, link.line, link.column, link.deps)}
        >
          <FileText />
          {translate('auto.components.sidebar.WorktreeCardMeta.2c67730e07', 'Open in Orca')}
          <DropdownMenuShortcut>{isMacUserAgent() ? '⌘ Click' : 'Ctrl+Click'}</DropdownMenuShortcut>
        </DropdownMenuItem>
      )}
      <DropdownMenuSeparator />
    </>
  )
}
