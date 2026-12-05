import { useCallback } from 'react'
import type { CommentMarkdownLinkClickHandler } from '@/components/sidebar/CommentMarkdown'
import { routeNativeChatHref } from '../../../../shared/native-chat/native-chat-href-routing'
import { useAppStore } from '../../store'
import type { NativeChatFileLinkContext } from './native-chat-file-link'
import { resolveNativeChatHttpLinkRouting } from './native-chat-link-target-actions'
import { openNativeChatWebLink } from './native-chat-web-link-actions'
import {
  isTerminalLinkActionActivation,
  isTerminalLinkDirectActivation,
  isTerminalMiddleClickActivation
} from '@/components/terminal-pane/terminal-link-activation'
import { httpLinkDirectClickDestination } from '@/lib/http-link-destinations'
import { useNativeChatFileLinkClick } from './use-native-chat-file-link-click'

export function useNativeChatLinkActions(
  context: NativeChatFileLinkContext | null
): CommentMarkdownLinkClickHandler | undefined {
  const openFileLink = useNativeChatFileLinkClick(context)

  const onLinkClick = useCallback<CommentMarkdownLinkClickHandler>(
    (event, href) => {
      if (!context) {
        return
      }
      const route = routeNativeChatHref(href)
      if (route.kind === 'file') {
        openFileLink?.(event, href)
        return
      }
      if (route.kind !== 'web' || !/^https?:/i.test(route.url)) {
        return
      }
      const state = useAppStore.getState()
      const direct = isTerminalLinkDirectActivation(event)
      const middle = isTerminalMiddleClickActivation(event)
      if (
        !direct &&
        !isTerminalLinkActionActivation(event) &&
        !(middle && state.settings?.terminalUrlMiddleClickBehavior !== 'none')
      ) {
        return
      }
      const routing = resolveNativeChatHttpLinkRouting(state, context.worktreeId)
      event.preventDefault()
      openNativeChatWebLink(
        route.url,
        { ...context, sourceOwner: routing.sourceOwner },
        direct
          ? httpLinkDirectClickDestination(routing.destinations, event.shiftKey)
          : routing.destinations.primary
      )
    },
    [context, openFileLink]
  )

  return context ? onLinkClick : undefined
}
