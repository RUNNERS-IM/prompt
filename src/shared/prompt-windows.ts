import { quoteStartupArg, type AgentStartupShell } from './tui-agent-startup-shell'
/**
 * Prompt windows: any number of full Prompt windows (Cmd+N, "Open in New Window" on a project).
 * Each terminal tab is shown by exactly one window. Main keeps a table "tab id -> window key";
 * a tab missing from it belongs to the main window. Moving a tab to another window only changes
 * the table; the receiving window attaches the same live terminal (release C's tab dragging uses
 * the same move).
 */

/** Query parameter on the renderer URL naming an extra window's key (absent: main window). */
export const PROMPT_WINDOW_QUERY = 'promptWindow'

/** Query parameter asking a new window to show a project first. */
export const PROMPT_OPEN_REPO_QUERY = 'promptOpenRepo'

/** Window key of the main window. */
export const PROMPT_MAIN_WINDOW_KEY = 'main'

/** Target of a tab move that opens a new window for the tab. */
export const PROMPT_NEW_WINDOW_TARGET = 'new'

export type PromptWindowSummary = {
  key: string
  /** 1-based position in the window list, main window first. */
  index: number
  /** The project (or workspace) the window shows, for menus. */
  label: string | null
  isSelf: boolean
}

/**
 * What a window should do once its session loaded: select tabs moved into it, or (a session copy)
 * open a new terminal in a workspace and run the copy command there.
 */
export type PromptWindowFocusRequest = {
  worktreeId: string
  tabId: string | null
  startCommand?: string
}

/** A Claude session id as Claude writes it; the copy command is built only from such an id. */
const CLAUDE_SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Command that starts a copy of a Claude session: the same conversation under a new id, so the
 * original keeps running on its own (claude --fork-session). Null for anything but a session id.
 */
export function promptClaudeSessionCopyCommand(
  sessionId: string,
  name?: string | null,
  shell: AgentStartupShell = 'posix'
): string | null {
  if (!CLAUDE_SESSION_ID.test(sessionId)) {
    return null
  }
  const base = `claude --resume ${sessionId} --fork-session`
  const title = name?.trim().replace(/\p{Cc}+/gu, ' ')
  if (!title) {
    return base
  }
  // 명령 프롬프트는 큰따옴표 안에서도 환경 변수를 펼친다. 특수 문자는 인코딩한 인수로만 전달한다.
  if (shell === 'cmd' && /["%!^&|<>()]|\\$/.test(title)) {
    const encoded = btoa(
      Array.from(new TextEncoder().encode(title), (byte) => String.fromCharCode(byte)).join('')
    )
    return `powershell.exe -NoProfile -Command "${base} --name ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encoded}')))"`
  }
  return `${base} --name ${quoteStartupArg(title, shell)}`
}

export function promptClaudeSessionCopyId(
  command: string,
  shell: AgentStartupShell
): string | null {
  const match = /^claude --resume (\S+) --fork-session(?: --name (.+))?$/.exec(command)
  if (!match) {
    if (shell !== 'cmd') {
      return null
    }
    const encoded =
      /^powershell\.exe -NoProfile -Command "claude --resume (\S+) --fork-session --name .*FromBase64String\('([A-Za-z0-9+/]+=*)'\)/.exec(
        command
      )
    if (!encoded) {
      return null
    }
    try {
      const title = new TextDecoder().decode(
        Uint8Array.from(atob(encoded[2]!), (char) => char.charCodeAt(0))
      )
      return promptClaudeSessionCopyCommand(encoded[1]!, title, shell) === command
        ? encoded[1]!
        : null
    } catch {
      return null
    }
  }
  const id = match[1]!
  const arg = match[2]
  if (!arg) {
    return promptClaudeSessionCopyCommand(id) === command ? id : null
  }
  const title =
    shell === 'cmd'
      ? arg.slice(1, -1)
      : shell === 'powershell'
        ? arg.slice(1, -1).replace(/(['‘’‚‛])\1/g, '$1')
        : arg.replace(
            /'([^']*)'|"(')"|"(\\\\)"/g,
            (_full, literal, apostrophe) => literal ?? apostrophe ?? '\\'
          )
  return promptClaudeSessionCopyCommand(id, title, shell) === command ? id : null
}

export function isPromptClaudeSessionCopyCommand(
  command: string,
  shell: AgentStartupShell = 'posix'
): boolean {
  return promptClaudeSessionCopyId(command, shell) !== null
}

export const PROMPT_WINDOWS_CHANNELS = {
  newWindow: 'promptWindows:new',
  openProject: 'promptWindows:openProject',
  list: 'promptWindows:list',
  moveTab: 'promptWindows:moveTab',
  openSessionCopy: 'promptWindows:openSessionCopy',
  takeFocusRequest: 'promptWindows:takeFocusRequest',
  changed: 'promptWindows:changed'
} as const

/** Worktree ids are "<repoId>::<path>"; the prefix tells which project a record belongs to. */
export function promptRepoIdOfWorktreeId(worktreeId: string): string | null {
  const index = worktreeId.indexOf('::')
  return index > 0 ? worktreeId.slice(0, index) : null
}

/** Prompt window settings, part of GlobalSettings. Unset means on for both. */
export type PromptWindowSettings = {
  /** Reopen the windows open at quit, with their tabs. */
  promptRestoreWindows?: boolean
  /** Every window shows every terminal tab; false goes back to one window per tab. Read at launch. */
  promptSharedTabs?: boolean
}

/** "Remember Open Windows" is on unless the user turned it off. */
export function isPromptRestoreWindowsOn(
  settings: PromptWindowSettings | null | undefined
): boolean {
  return settings?.promptRestoreWindows !== false
}

/** Every window shows every terminal tab unless the hidden setting turned it off. */
export function isPromptSharedTabsOn(settings: PromptWindowSettings | null | undefined): boolean {
  return settings?.promptSharedTabs !== false
}
