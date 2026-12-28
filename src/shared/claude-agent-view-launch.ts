import { findClaudeExecutableIndex } from './agent-resume-launch-command'
import type { CommandTokenSpan } from './commit-message-prompt'
import {
  quoteStartupArg,
  tokenizeStartupCommand,
  type AgentStartupShell
} from './tui-agent-startup-shell'

/**
 * The end offset of the `claude` token in a plain `claude …` launch line, or -1 when the line is
 * shell syntax this module cannot rewrite safely (pipes, `ssh host claude`, quoting the target
 * shell would read differently).
 */
function plainClaudeLaunch(
  command: string,
  shell: AgentStartupShell
): { tokens: string[]; spans: CommandTokenSpan[]; index: number } | null {
  const parsed = tokenizeStartupCommand(command, shell)
  if (!parsed.ok) {
    return null
  }
  const index = findClaudeExecutableIndex(parsed.tokens, shell)
  if (
    index < 0 ||
    parsed.tokens
      .slice(0, index)
      .some(
        (token, at) =>
          !(
            (shell === 'posix' && /^[A-Za-z_][A-Za-z0-9_]*=/.test(token)) ||
            (shell === 'powershell' && at === 0 && token === '&')
          )
      )
  ) {
    return null
  }
  for (let i = 0; i <= parsed.tokens.length; i++) {
    const start = i === 0 ? 0 : parsed.spans[i - 1].end
    const end = i === parsed.tokens.length ? command.length : parsed.spans[i].start
    if (!/^[ \t]*$/.test(command.slice(start, end))) {
      return null
    }
    if (
      i < parsed.tokens.length &&
      parsed.spans[i].divergesFromShell &&
      !(shell === 'powershell' && i === 0 && parsed.tokens[i] === '&')
    ) {
      return null
    }
  }
  return { tokens: parsed.tokens, spans: parsed.spans, index }
}

// Restart lines start with Ctrl-U so stray keys typed into the new shell are dropped first.
const LINE_CLEAR = '\x15'

function withLeadingLineClearKept(command: string, rewrite: (line: string) => string): string {
  let cleared = 0
  while (command[cleared] === LINE_CLEAR) {
    cleared += 1
  }
  const prefix = command.slice(0, cleared)
  return prefix + rewrite(command.slice(prefix.length))
}

export function withClaudeAgentViewPlugin(
  command: string,
  root: string,
  shell: AgentStartupShell
): string {
  return withLeadingLineClearKept(command, (line) => {
    const launch = plainClaudeLaunch(line, shell)
    if (!launch) {
      return line
    }
    const end = launch.spans[launch.index].end
    return `${line.slice(0, end)} --plugin-dir ${quoteStartupArg(root, shell)}${line.slice(end)}`
  })
}

export const CLAUDE_BYPASS_PERMISSION_MODE = 'bypassPermissions'

/**
 * Pins a Claude terminal launch to `--permission-mode bypassPermissions`, replacing any other
 * mode the line names. Why: sessions resumed without a mode flag were found running in `auto`
 * and stopped for hours at a memory-file write prompt (2026-12-28 m1-max-1, user answer 1C:
 * every start, resume and restart is bypass). Arguments after `--` are prompt text, not flags.
 */
export function withClaudeBypassPermissionMode(command: string, shell: AgentStartupShell): string {
  return withLeadingLineClearKept(command, (line) => {
    const launch = plainClaudeLaunch(line, shell)
    if (!launch) {
      return line
    }
    const { tokens, spans, index } = launch
    for (let i = index + 1; i < tokens.length; i++) {
      const token = tokens[i]
      if (token === '--') {
        break
      }
      if (token.startsWith('--permission-mode=')) {
        if (token === `--permission-mode=${CLAUDE_BYPASS_PERMISSION_MODE}`) {
          return line
        }
        return `${line.slice(0, spans[i].start)}--permission-mode=${CLAUDE_BYPASS_PERMISSION_MODE}${line.slice(spans[i].end)}`
      }
      if (token === '--permission-mode' && i + 1 < tokens.length) {
        if (tokens[i + 1] === CLAUDE_BYPASS_PERMISSION_MODE) {
          return line
        }
        return `${line.slice(0, spans[i + 1].start)}${CLAUDE_BYPASS_PERMISSION_MODE}${line.slice(spans[i + 1].end)}`
      }
    }
    const end = spans[index].end
    return `${line.slice(0, end)} --permission-mode ${CLAUDE_BYPASS_PERMISSION_MODE}${line.slice(end)}`
  })
}
