import { useCallback } from 'react'
import type { CommentMarkdownLinkClickHandler } from '@/components/sidebar/CommentMarkdown'
import { openDetectedFilePath } from '@/components/terminal-pane/terminal-file-open-routing'
import {
  isTerminalLinkActionActivation,
  isTerminalMiddleClickActivation
} from '@/components/terminal-pane/terminal-link-activation'
import { useAppStore } from '../../store'
import { routeNativeChatHref } from '../../../../shared/native-chat/native-chat-href-routing'
import { resolveNativeChatFileLink, type NativeChatFileLinkContext } from './native-chat-file-link'
import { showFileLinkUnresolvedToast } from './native-chat-file-link-toasts'
import { nativeChatFileOpenDeps } from './native-chat-link-target-actions'

export function useNativeChatFileLinkClick(
  context: NativeChatFileLinkContext | null
): CommentMarkdownLinkClickHandler | undefined {
  const openFileLink = useCallback<CommentMarkdownLinkClickHandler>(
    (event, href) => {
      if (!context) {
        return
      }
      const route = routeNativeChatHref(href)
      if (route.kind !== 'file') {
        return
      }
      const middleClick = isTerminalMiddleClickActivation(event)
      if (
        event.button === 1 &&
        (!middleClick || useAppStore.getState().settings?.terminalUrlMiddleClickBehavior === 'none')
      ) {
        event.preventDefault()
        return
      }
      event.preventDefault()
      event.stopPropagation()
      const target = resolveNativeChatFileLink(href, context)
      if (!target) {
        showFileLinkUnresolvedToast(route.pathText)
        return
      }
      openDetectedFilePath(target.absolutePath, target.line, target.column, {
        ...nativeChatFileOpenDeps(target, context),
        ...(isTerminalLinkActionActivation(event) || middleClick
          ? { preferSystemDefault: true }
          : { openWithSystemDefault: event.shiftKey })
      })
    },
    [context]
  )
  return context ? openFileLink : undefined
}
