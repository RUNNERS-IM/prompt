import type { CommandSpec } from '../args'
import { GLOBAL_FLAGS } from '../args'

// `prompt session dedupe`: 같은 대화를 돌리는 창이 둘 이상이면 하나만 남긴다(2026-12-24 m3-pro-1 겹친 세션 19개).
export const PROMPT_SESSION_DEDUPE_SPEC: CommandSpec = {
  handlerPath: ['prompt', 'session', 'dedupe'],
  path: ['session', 'dedupe'],
  summary: 'Close extra windows running the same conversation',
  usage: 'prompt session dedupe [--all-hosts] [--dry-run] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'all-hosts', 'dry-run'],
  flagAliases: { all: 'all-hosts' },
  destructive: true,
  notes: [
    'Keeps one of the live sessions on this Mac that share an agent and a resume id and closes the rest with their tabs. Kept first: one writing an answer or running background work, then one still in a tab, then the one listed first. An extra session that is busy or has text in its input box is held open.',
    'Then closes sidebar tabs that have no terminal but hold a conversation already running in another tab. Only the tab goes; no process is stopped.',
    '--dry-run closes nothing. --all-hosts (or --all) runs it on every online Mac over SSH. macOS only.'
  ],
  examples: ['prompt session dedupe --dry-run', 'prompt session dedupe --all']
}
