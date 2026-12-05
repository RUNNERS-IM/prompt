import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  registerHttpLinkStoreAccessor,
  registerWorkspaceHttpLinkBrowserOpener
} from '@/lib/http-link-routing'
import {
  closeTerminalLinkActionRequest,
  requestTerminalLinkAction,
  type TerminalLinkActionContext,
  type TerminalLinkActionRequest
} from './terminal-link-action-request'
import { handleOscLink } from './terminal-osc-link-routing'
import { handleTerminalHttpLink } from './terminal-url-link-hit-testing'

const openUrl = vi.fn()
const createBrowserTab = vi.fn()
const setActiveWorktree = vi.fn()
const openRuntimeBrowserTab = vi.fn((): Promise<string | null> => Promise.resolve(null))

function plainEvent(): MouseEvent {
  return {
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    clientX: 40,
    clientY: 60,
    preventDefault: vi.fn()
  } as unknown as MouseEvent
}

function middleEvent(): MouseEvent {
  const event = plainEvent()
  Object.defineProperty(event, 'button', { value: 1 })
  return event
}

// Plain web-link clicks open the system browser at once, so the destination popover is reached by middle click.
function popoverContext(request = vi.fn()): TerminalLinkActionContext {
  return { ...actionContext(request), middleClickBehavior: 'actions' }
}

function actionContext(request = vi.fn()): TerminalLinkActionContext {
  return {
    paneId: 7,
    pointerGesture: { canRequestAction: () => true, dispose: vi.fn() },
    claimPtyMouse: vi.fn(() => true),
    request,
    focusTerminal: vi.fn()
  }
}

beforeEach(() => {
  vi.stubGlobal('navigator', { userAgent: 'Macintosh' })
  vi.stubGlobal('window', { api: { shell: { openUrl } } })
  registerHttpLinkStoreAccessor(() => ({
    settings: { openLinksInApp: false },
    setActiveWorktree,
    createBrowserTab
  }))
  registerWorkspaceHttpLinkBrowserOpener(openRuntimeBrowserTab)
})

afterEach(() => {
  registerWorkspaceHttpLinkBrowserOpener(null)
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('terminal link action routing', () => {
  it('keeps a replacement request when the previous popover dismisses', () => {
    const first = { destination: 'https://first.example' } as TerminalLinkActionRequest
    const second = { destination: 'https://second.example' } as TerminalLinkActionRequest

    expect(closeTerminalLinkActionRequest(second, first)).toBe(second)
    expect(closeTerminalLinkActionRequest(first, first)).toBeNull()
  })

  it('claims PTY mouse ownership only after the pointer gesture is eligible', () => {
    const claimPtyMouse = vi.fn(() => true)
    const request = vi.fn()
    const context = actionContext(request)
    context.claimPtyMouse = claimPtyMouse

    expect(
      requestTerminalLinkAction(plainEvent(), context, {
        destination: 'https://example.com',
        kind: 'url',
        primary: { label: 'Open', run: vi.fn() }
      })
    ).toBe(true)
    expect(claimPtyMouse).toHaveBeenCalledOnce()
    expect(claimPtyMouse.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(context.focusTerminal).mock.invocationCallOrder[0]
    )
  })

  it('opens the primary destination directly when plain-click mode is enabled', () => {
    const request = vi.fn()
    const run = vi.fn()
    const context = actionContext(request)
    context.plainClickBehavior = 'open'

    expect(
      requestTerminalLinkAction(plainEvent(), context, {
        destination: 'https://example.com',
        kind: 'url',
        primary: { label: 'Open', run }
      })
    ).toBe(true)
    expect(run).toHaveBeenCalledOnce()
    expect(request).not.toHaveBeenCalled()
  })

  it('opens a URL on middle click when configured', () => {
    const run = vi.fn()
    const context = actionContext()
    context.middleClickBehavior = 'open'
    expect(
      requestTerminalLinkAction(middleEvent(), context, {
        destination: 'https://example.com',
        kind: 'url',
        primary: { label: 'Open', run }
      })
    ).toBe(true)
    expect(run).toHaveBeenCalledOnce()
  })

  it('opens plain clicks regardless of the saved none setting', () => {
    const context = actionContext()
    context.plainClickBehavior = 'none'
    context.middleClickBehavior = 'open'
    const event = plainEvent()
    const run = vi.fn()

    expect(
      requestTerminalLinkAction(event, context, {
        destination: 'https://example.com',
        kind: 'url',
        primary: { label: 'Open', run }
      })
    ).toBe(true)
    expect(context.claimPtyMouse).toHaveBeenCalledOnce()
    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(context.request).not.toHaveBeenCalled()
    expect(run).toHaveBeenCalledOnce()
  })

  it('keeps middle click available when plain clicks stay with the terminal', () => {
    const run = vi.fn()
    const context = actionContext()
    context.plainClickBehavior = 'none'
    context.middleClickBehavior = 'open'
    expect(
      requestTerminalLinkAction(middleEvent(), context, {
        destination: 'https://example.com',
        kind: 'url',
        primary: { label: 'Open', run }
      })
    ).toBe(true)
    expect(run).toHaveBeenCalledOnce()
  })

  it('leaves PTY mouse ownership with an ineligible pointer gesture', () => {
    const context = actionContext()
    context.pointerGesture.canRequestAction = () => false

    expect(
      requestTerminalLinkAction(plainEvent(), context, {
        destination: 'https://example.com',
        kind: 'url',
        primary: { label: 'Open', run: vi.fn() }
      })
    ).toBe(false)
    expect(context.claimPtyMouse).not.toHaveBeenCalled()
    expect(context.request).not.toHaveBeenCalled()
  })

  it('leaves the action closed when the child already owns the gesture', () => {
    const context = actionContext()
    context.claimPtyMouse = vi.fn(() => false)

    expect(
      requestTerminalLinkAction(plainEvent(), context, {
        destination: 'https://example.com',
        kind: 'url',
        primary: { label: 'Open', run: vi.fn() }
      })
    ).toBe(false)
    expect(context.request).not.toHaveBeenCalled()
  })

  it('opens a plain web-link click in the system browser without a popover, even when Prompt Browser is the default', () => {
    const request = vi.fn()

    expect(
      handleTerminalHttpLink('https://example.com/path', plainEvent(), {
        worktreeId: 'wt-1',
        linkActionContext: actionContext(request),
        actionDestinations: { primary: 'orca', alternate: 'system' }
      })
    ).toBe(true)
    expect(request).not.toHaveBeenCalled()
    expect(openUrl).toHaveBeenCalledWith('https://example.com/path')
    expect(openRuntimeBrowserTab).not.toHaveBeenCalled()
  })

  it.each(['system', 'orca'] as const)(
    'opens the primary %s browser on old actions middle click',
    (primary) => {
      const request = vi.fn()
      expect(
        handleTerminalHttpLink('https://example.com/path', middleEvent(), {
          worktreeId: 'wt-1',
          linkActionContext: popoverContext(request),
          actionDestinations: { primary }
        })
      ).toBe(true)
      expect(request).not.toHaveBeenCalled()
      expect(primary === 'system' ? openUrl : openRuntimeBrowserTab).toHaveBeenCalledOnce()
    }
  )

  it('leaves a disabled middle click with the terminal', () => {
    const context = { ...actionContext(), middleClickBehavior: 'none' as const }
    const event = middleEvent()
    expect(
      handleTerminalHttpLink('https://example.com/path', event, {
        worktreeId: 'wt-1',
        linkActionContext: context
      })
    ).toBe(false)
    expect(context.claimPtyMouse).not.toHaveBeenCalled()
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it('uses Shift+modifier for the alternate local destination', () => {
    const event = { ...plainEvent(), metaKey: true, shiftKey: true }

    handleTerminalHttpLink('https://example.com/path', event, {
      worktreeId: 'wt-1',
      actionDestinations: { primary: 'system', alternate: 'orca' }
    })

    expect(openRuntimeBrowserTab).toHaveBeenCalledWith({
      workspaceId: 'wt-1',
      url: 'https://example.com/path',
      intent: { kind: 'url' },
      linkContext: { linkIntent: null, canReveal: expect.any(Function) }
    })
    expect(openUrl).not.toHaveBeenCalled()
  })

  it('keeps Shift+modifier on the only capability-backed destination', () => {
    const event = { ...plainEvent(), metaKey: true, shiftKey: true }

    handleTerminalHttpLink('https://example.com/path', event, {
      worktreeId: 'wt-1',
      sourceOwner: { kind: 'runtime', runtimeEnvironmentId: 'env-1' },
      actionDestinations: { primary: 'system' }
    })

    expect(openUrl).toHaveBeenCalledWith('https://example.com/path')
    expect(openRuntimeBrowserTab).not.toHaveBeenCalled()
  })

  it('opens the actual hidden OSC 8 destination in the system browser', () => {
    const request = vi.fn()
    const destination = 'https://example.com'

    expect(
      handleOscLink(destination, plainEvent(), {
        worktreeId: 'wt-1',
        worktreePath: '/repo',
        startupCwd: '/repo',
        linkActionContext: actionContext(request)
      })
    ).toBe(true)
    expect(request).not.toHaveBeenCalled()
    expect(openUrl).toHaveBeenCalledWith('https://example.com/')
  })
})
