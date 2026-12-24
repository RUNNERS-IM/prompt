import type { CommandSpec } from '../args'
import { GLOBAL_FLAGS } from '../args'

// `prompt terminal prune`: 에이전트 없이 셸만 남아 오래 쉰 터미널을 닫는다(2026-12-24 m3-pro-1 요청).
export const PROMPT_TERMINAL_PRUNE_SPEC: CommandSpec = {
  handlerPath: ['prompt', 'terminal', 'prune'],
  path: ['terminal', 'prune'],
  summary: 'Close idle terminals that only hold a shell',
  usage: 'prompt terminal prune [--idle <hours>] [--all-hosts] [--dry-run] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'idle', 'all-hosts', 'dry-run'],
  flagAliases: { all: 'all-hosts' },
  destructive: true,
  notes: [
    'Closes a terminal only when it runs no agent, its foreground process is a shell with nothing running under it, and it printed nothing for --idle hours (default 6). Anything that cannot be checked is left open. The terminal running this command is never closed.',
    '--dry-run closes nothing. --all-hosts (or --all) runs it on every online Mac over SSH. macOS only.'
  ],
  examples: ['prompt terminal prune --dry-run', 'prompt terminal prune --idle 24 --all']
}
