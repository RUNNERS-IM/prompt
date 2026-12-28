import { expect, it } from 'vitest'
import {
  withClaudeAgentViewPlugin,
  withClaudeBypassPermissionMode
} from './claude-agent-view-launch'
import { tokenizeStartupCommand, type AgentStartupShell } from './tui-agent-startup-shell'

it.each(['posix', 'powershell', 'cmd'] as const)(
  'preserves existing plugin arguments and prompts in %s',
  (shell: AgentStartupShell) => {
    const command = 'claude --plugin-dir user-plugin --resume session -- "my prompt"'
    const result = withClaudeAgentViewPlugin(command, 'orca plugin', shell)
    const parsed = tokenizeStartupCommand(result, shell)
    expect(parsed.ok && parsed.tokens).toEqual([
      'claude',
      '--plugin-dir',
      'orca plugin',
      '--plugin-dir',
      'user-plugin',
      '--resume',
      'session',
      '--',
      'my prompt'
    ])
  }
)

it.each(['ssh host claude', 'bash -c claude', 'echo /bin/claude', 'claude && echo done'])(
  'leaves shell syntax and ambiguous executables unchanged: %s',
  (command) => {
    expect(withClaudeAgentViewPlugin(command, '/orca/plugin', 'posix')).toBe(command)
  }
)

it.each([
  ['claude --resume abc', 'claude --permission-mode bypassPermissions --resume abc'],
  ['\x15claude --resume abc', '\x15claude --permission-mode bypassPermissions --resume abc'],
  [
    'claude --permission-mode auto --resume abc',
    'claude --permission-mode bypassPermissions --resume abc'
  ],
  ['claude --permission-mode=plan', 'claude --permission-mode=bypassPermissions'],
  [
    'claude --permission-mode bypassPermissions --resume abc',
    'claude --permission-mode bypassPermissions --resume abc'
  ],
  [
    'claude --dangerously-skip-permissions',
    'claude --permission-mode bypassPermissions --dangerously-skip-permissions'
  ],
  [
    'CLAUDE_CONFIG_DIR=/x claude -- "--permission-mode auto"',
    'CLAUDE_CONFIG_DIR=/x claude --permission-mode bypassPermissions -- "--permission-mode auto"'
  ]
])('pins the bypass permission mode: %s', (command, expected) => {
  expect(withClaudeBypassPermissionMode(command, 'posix')).toBe(expected)
})

it.each(['codex resume abc', 'ssh host claude', 'claude && echo done'])(
  'leaves other launch lines unchanged: %s',
  (command) => {
    expect(withClaudeBypassPermissionMode(command, 'posix')).toBe(command)
  }
)

it('keeps the plugin and the bypass mode on a restart line', () => {
  const withPlugin = withClaudeAgentViewPlugin('\x15claude --resume abc', '/p', 'posix')
  expect(withClaudeBypassPermissionMode(withPlugin, 'posix')).toBe(
    "\x15claude --permission-mode bypassPermissions --plugin-dir '/p' --resume abc"
  )
})
