import { createRoot, type Root } from 'react-dom/client'
import { TooltipProvider } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuItem
} from '@/components/ui/dropdown-menu'
import { SortableTabContextMenu } from '@/components/tab-bar/SortableTabContextMenu'
import TerminalContextMenu from '@/components/terminal-pane/TerminalContextMenu'
import { SessionActionMenuItems } from '@/components/right-sidebar/AiVaultSessionActionMenuItems'
import {
  WorktreeOpenInMenuItems,
  openOpenInAppsSettings
} from '@/components/sidebar/WorktreeOpenInMenu'
import { translate } from '@/i18n/i18n'

const noop = (): void => {}
const point = { x: 360, y: 95 }
let surface: Root | undefined
let host: HTMLDivElement | undefined

export function showMenu(name: string): void {
  surface?.unmount()
  host?.remove()
  if (name === 'close') {
    return
  }
  host = document.createElement('div')
  host.style.cssText = 'position:fixed;top:96px;left:350px;z-index:100'
  document.body.append(host)
  surface = createRoot(host)
  const menu =
    name === 'tab' ? (
      <SortableTabContextMenu
        tab={{ id: 'test-menu', worktreeId: 'sample', color: null }}
        unifiedTabId="test-menu"
        groupId="test-menu-group"
        isActive
        open
        point={point}
        tabCount={3}
        hasTabsToRight
        hasTabsToLeft
        isPinned={false}
        onOpenChange={noop}
        onActivate={noop}
        onClose={noop}
        onCloseOthers={noop}
        onCloseToRight={noop}
        onCloseToLeft={noop}
        onRenameOpen={noop}
        onSetTabColor={noop}
        onTogglePin={noop}
        canToggleViewMode
        isChatView
        onToggleViewMode={noop}
      />
    ) : name === 'terminal' ? (
      <TerminalContextMenu
        open
        onOpenChange={noop}
        menuPoint={point}
        menuOpenedAtRef={{ current: 0 }}
        canClosePane
        closePaneLabel="칸 닫기"
        canExpandPane
        menuPaneIsExpanded={false}
        onCopy={noop}
        onSelectAll={noop}
        onPaste={noop}
        onSplitRight={noop}
        onSplitDown={noop}
        keybindings={{}}
        canEqualizePaneSizes
        onEqualizePaneSizes={noop}
        onClosePane={noop}
        onClearScreen={noop}
        onResetTerminal={noop}
        canContinueAgentSessionInNewSession
        onContinueAgentSessionInNewSession={noop}
        onForkAgentSession={noop}
        canToggleNativeChat
        isNativeChatView={false}
        onToggleNativeChat={noop}
        onCopyAgentSessionContext={noop}
        quickCommandHosts={[]}
        quickCommandHostLoadFailed={false}
        quickCommandHostOwnershipPending={false}
        quickCommandRepoLabel={null}
        onQuickCommand={noop}
        onAddQuickCommand={noop}
        onToggleExpand={noop}
        onSetTitle={noop}
        onClearPaneTitle={noop}
        canClearPaneTitle
        onCopyTerminalId={noop}
        onCopyPaneId={noop}
        canCopyAgentSessionId
        onCopyAgentSessionId={noop}
      />
    ) : (
      <DropdownMenu open>
        <DropdownMenuTrigger>{name === 'session' ? 'Claude' : '다음에서 열기'}</DropdownMenuTrigger>
        <DropdownMenuContent>
          {name === 'session' ? (
            <SessionActionMenuItems
              resumeDisabled={false}
              resumeLabel="새 탭에서 재개"
              onResume={noop}
              onResumeInNewChat={noop}
              showJumpToWorktree
              onJumpToWorktree={noop}
              onContinueInNewSession={noop}
              onCopyId={noop}
              onRevealLog={noop}
              onOpenCwd={noop}
              deleteBlockedReason={null}
              onDelete={noop}
            />
          ) : (
            <>
              <WorktreeOpenInMenuItems worktreePath="/tmp" />
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={openOpenInAppsSettings}>
                {translate(
                  'auto.components.sidebar.WorktreeOpenInMenu.1417fd8380',
                  'Customize apps...'
                )}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    )
  surface.render(<TooltipProvider>{menu}</TooltipProvider>)
}
