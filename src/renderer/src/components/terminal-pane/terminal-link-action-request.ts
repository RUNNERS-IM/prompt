import type { TerminalLinkPointerGesture } from './terminal-link-pointer-gesture'
import {
  isTerminalLinkActionActivation,
  isTerminalMiddleClickActivation
} from './terminal-link-activation'
import type { TerminalLinkClickBehavior } from './terminal-link-click-behavior'
import type { HttpLinkSourceOwner } from '@/lib/http-link-routing'
import {
  closeLinkActionRequest,
  type LinkAction,
  type LinkActionKind,
  type LinkActionRequest
} from '@/components/link-actions/link-action-request'

export type TerminalLinkActionKind = LinkActionKind

export type TerminalLinkAction = LinkAction

export type TerminalLinkActionRequest = LinkActionRequest & { paneId: number }

export type TerminalLinkActionRequester = (request: TerminalLinkActionRequest) => void

export type TerminalLinkActionContext = {
  paneId: number
  pointerGesture: TerminalLinkPointerGesture
  claimPtyMouse: () => boolean
  request?: TerminalLinkActionRequester
  focusTerminal: () => void
  plainClickBehavior?: TerminalLinkClickBehavior
  middleClickBehavior?: TerminalLinkClickBehavior
  /** The host running the pane's shell; absent reads as not this machine. */
  sourceOwner?: HttpLinkSourceOwner
}

export function closeTerminalLinkActionRequest(
  current: TerminalLinkActionRequest | null,
  dismissed?: TerminalLinkActionRequest
): TerminalLinkActionRequest | null {
  return closeLinkActionRequest(current, dismissed)
}

type LinkActionDetails = Pick<
  TerminalLinkActionRequest,
  'destination' | 'copyValue' | 'kind' | 'primary' | 'alternate' | 'secondaryActions'
>

export function requestTerminalLinkAction(
  event: MouseEvent | undefined,
  context: TerminalLinkActionContext | null | undefined,
  details: LinkActionDetails
): boolean {
  if (
    !event ||
    !context ||
    !(
      isTerminalLinkActionActivation(event) ||
      (isTerminalMiddleClickActivation(event) && context.middleClickBehavior !== 'none')
    ) ||
    !context.pointerGesture.canRequestAction(event)
  ) {
    return false
  }

  if (!context.claimPtyMouse()) {
    return false
  }
  event.preventDefault()
  context.focusTerminal()
  details.primary?.run()
  return true
}
