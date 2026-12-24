import type { CommandSpec } from '../args'
import { GLOBAL_FLAGS, LOCAL_COMMAND_FLAGS } from '../args'
import { TERMINAL_SEND_COMMAND_SPEC } from './terminal-send'
import { PROMPT_SESSION_DEDUPE_SPEC } from './prompt-session-dedupe'
import { PROMPT_TERMINAL_PRUNE_SPEC } from './prompt-terminal-prune'

// Commands that exist only in the `prompt` tree; their handlers live under the `prompt` key prefix.
function promptSpec(spec: Omit<CommandSpec, 'handlerPath'>): CommandSpec {
  return { ...spec, handlerPath: ['prompt', ...spec.path] }
}

const SELECTOR_NOTE =
  'Selectors accept a name, a short id prefix (6+ characters, like a git short sha), or the full id. When more than one item matches, nothing runs and the command fails with code `ambiguous` and the candidates. Scripts should pass full ids from --json.'

const PROJECT_ID_NOTE =
  'A project also answers to its project id, the projectId field of `prompt project list --json` (repo:<id> for a folder or a repository without a remote, github:owner/name for a GitHub repository).'

const SESSION_SELECTOR_NOTE =
  'A session is an agent conversation (Claude, Codex, ...) running in a terminal. <session> takes its name, a short id prefix, the full terminal id, or its resume id. Omit it to use the session in the current terminal.'

function sessionSpec(
  verb: string,
  summary: string,
  usage: string,
  flags: readonly string[],
  extra: Partial<CommandSpec> = {}
): CommandSpec {
  return promptSpec({
    path: ['session', verb],
    summary,
    usage,
    allowedFlags: [...GLOBAL_FLAGS, 'session', ...flags],
    positionalArgs: ['session'],
    notes: [SESSION_SELECTOR_NOTE, ...(extra.notes ?? [])],
    ...(extra.examples ? { examples: extra.examples } : {}),
    ...(extra.destructive ? { destructive: true } : {}),
    ...(extra.flagAliases ? { flagAliases: extra.flagAliases } : {})
  })
}

const SEND_FLAGS = TERMINAL_SEND_COMMAND_SPEC.allowedFlags.filter(
  (flag) => !GLOBAL_FLAGS.includes(flag) && flag !== 'terminal'
)

export const PROMPT_NEW_COMMAND_SPECS: CommandSpec[] = [
  promptSpec({
    path: ['codex', 'home'],
    summary: 'Print the local Codex home selected in Prompt',
    usage: 'prompt codex home',
    allowedFlags: []
  }),
  promptSpec({
    path: ['app', 'version'],
    summary: 'Print the version of this Prompt CLI',
    usage: 'prompt app version [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS]
  }),
  promptSpec({
    path: ['app', 'update'],
    summary: 'Download the newest Prompt release, install it, and restart the app',
    usage: 'prompt app update [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      'Asks the running Prompt app to check for a new release. When there is one, it downloads it (waiting up to 10 minutes), then quits and restarts on the new version the same way the Install button does. Open terminals and sessions are handled as that button handles them.',
      'Prints `Prompt is already up to date (<version>).` when there is nothing to install, or `Installing Prompt <version> and restarting.` just before the app quits.',
      '--json prints result.status (up-to-date or installing) and result.version; installing also has result.fromVersion.',
      'A failed check or download fails the command with code `update_check_failed` or `update_download_failed`.'
    ],
    examples: ['prompt app update', 'ssh office-mac prompt app update --json']
  }),
  promptSpec({
    path: ['project', 'list'],
    summary: 'List projects and the hosts each is set up on',
    usage: 'prompt project list [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      'HOST shows where each project is set up: this machine, an SSH target, or a paired server. A project set up on several hosts lists them comma-separated, with the state of any host that is not ready, e.g. `this machine, gpu-box (not set up)`.',
      '--json lists projects under result.items, each with id, name, kind, path, projectId, and hosts. hosts holds { id, name, state } per host; id is the value --host takes. projectId is the project id that `prompt project setup`, `prompt workspace create --project`, and `prompt automation` flags take.',
      'A project that is set up only as a host setup, with no folder in the sidebar, is listed with its project id as id.'
    ],
    examples: ['prompt project list', 'prompt project list --json']
  }),
  promptSpec({
    path: ['project', 'add'],
    summary: 'Add a git repository or a plain folder as a project',
    usage: 'prompt project add <path> [--kind git|folder] [--name <name>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'path', 'kind', 'name'],
    positionalArgs: ['path'],
    notes: [
      '--kind folder registers a folder that is not a git repository; without --kind, Prompt detects it.',
      '--name sets the name shown in the sidebar; it defaults to the folder name.'
    ],
    examples: [
      'prompt project add ~/src/app',
      'prompt project add ~/Documents/notes --kind folder --name "Notes" --json'
    ]
  }),
  promptSpec({
    path: ['project', 'show'],
    summary: 'Show one project',
    usage: 'prompt project show <project> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'project'],
    positionalArgs: ['project'],
    notes: [SELECTOR_NOTE, PROJECT_ID_NOTE]
  }),
  promptSpec({
    path: ['project', 'set'],
    summary: 'Change a project name, icon, color, base ref, or worktree visibility',
    usage:
      'prompt project set <project> [--name <name>] [--icon <file>|emoji:<emoji>|lucide:<Icon>|none] [--color <#hex>|none] [--base-ref <ref>] [--external-worktree-visibility show|hide|inherit] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'project',
      'name',
      'icon',
      'color',
      'base-ref',
      'external-worktree-visibility'
    ],
    positionalArgs: ['project'],
    notes: [
      SELECTOR_NOTE,
      PROJECT_ID_NOTE,
      '--icon <file> takes a PNG or WebP image. On macOS a file over 256 KB or over 96px on its longest side is shrunk to a 96px PNG first; elsewhere it must be at most 256 KB. emoji:<emoji> and lucide:<IconName> pick a built-in icon; none restores the default.',
      '--color takes a hex color such as #22c55e; none restores the default.',
      '--base-ref sets the default base ref for new workspaces.'
    ],
    examples: [
      'prompt project set app --icon ~/Pictures/app.png',
      'prompt project set 3f2a9c --name "App" --color #22c55e --json'
    ]
  }),
  promptSpec({
    path: ['project', 'remove'],
    destructive: true,
    summary: 'Remove a project from the sidebar (files on disk are kept)',
    usage: 'prompt project remove <project> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'project'],
    positionalArgs: ['project'],
    notes: [SELECTOR_NOTE, PROJECT_ID_NOTE]
  }),
  promptSpec({
    path: ['project', 'clone'],
    summary: 'Clone a git repository and add it as a project',
    usage: 'prompt project clone <url> --destination <dir> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'url', 'destination'],
    positionalArgs: ['url'],
    examples: ['prompt project clone https://github.com/owner/app.git --destination ~/src']
  }),
  promptSpec({
    path: ['project', 'create'],
    summary: 'Create a new folder or git repository and add it as a project',
    usage: 'prompt project create <name> --parent <dir> [--kind git|folder] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'name', 'parent', 'kind'],
    positionalArgs: ['name'],
    examples: ['prompt project create notes --parent ~/Documents --kind folder']
  }),
  promptSpec({
    path: ['workspace', 'list'],
    summary: 'List workspaces (worktrees and folders)',
    usage: 'prompt workspace list [--project <project>] [--limit <n>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'project', 'limit'],
    notes: [
      SELECTOR_NOTE,
      PROJECT_ID_NOTE,
      '--json lists workspaces under result.items, each with id, name, project, branch, and path.'
    ]
  }),
  promptSpec({
    path: ['terminal', 'list'],
    summary: 'List live terminals without their output',
    usage: 'prompt terminal list [--workspace <workspace>] [--limit <n>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'workspace', 'limit'],
    notes: [
      '--json lists terminals under result.items, each with id, name, project, workspace, agent, state, and lastOutputAt.',
      'Use `prompt terminal read <terminal>` for output.'
    ]
  }),
  promptSpec({
    path: ['session', 'list'],
    summary: 'List agent sessions and their resume ids',
    usage:
      'prompt session list [--project <project>] [--workspace <workspace>] [--all-hosts] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'project', 'workspace', 'all-hosts'],
    notes: [
      '--all-hosts adds a Mac column and lists every online Mac on your Tailscale network, reading each over SSH from macOS; a Mac it cannot read is shown as skipped. It cannot be combined with --project or --workspace.',
      'Lists terminals running an agent. resumeId is the id `prompt session resume` takes; it is empty until the agent reports it.',
      '--json lists sessions under result.items, each with id, name, agent, project, workspace, state, resumeId, and lastOutputAt.',
      'Use `prompt session read <session>` for the conversation output.'
    ]
  }),
  promptSpec({
    path: ['session', 'resume'],
    summary: 'Reopen an earlier agent conversation in a new terminal',
    usage:
      'prompt session resume <resume-id> [--agent claude|codex] [--workspace <workspace>] [--name <name>] [--focus] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'resume-id', 'agent', 'workspace', 'name', 'focus'],
    positionalArgs: ['resume-id'],
    notes: [
      '--agent defaults to claude. The conversation reopens in the workspace that contains the current directory unless --workspace names another; agents look up the conversation by that folder.',
      'Refuses when a live session already has this resume id; use that session instead.'
    ],
    examples: [
      'prompt session resume 0f5c2d1e-7a4b-4c1e-9d0a-2b6f8e3c1a77',
      'prompt session resume 0f5c2d1e-7a4b-4c1e-9d0a-2b6f8e3c1a77 --workspace app --focus'
    ]
  }),
  promptSpec({
    path: ['session', 'move'],
    summary: 'Move a session to another workspace',
    usage: 'prompt session move <session> --workspace <workspace> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'session', 'workspace'],
    positionalArgs: ['session'],
    notes: [
      'Moves the tab and its shell to the target workspace on this computer. A session that is running a program is not moved: the command fails with code `not_moved` and the reason, and changes nothing.'
    ]
  }),
  sessionSpec(
    'close',
    'Close a session and its tab, and wait until the close is saved',
    'prompt session close [<session>] [--json]',
    [],
    { destructive: true, examples: ['prompt session close 3f2a9c'] }
  ),
  sessionSpec(
    'rename',
    'Rename a session',
    'prompt session rename [<session>] --name <name> [--json]',
    ['name'],
    { notes: ['Pass an empty --name to return to the automatic name.'] }
  ),
  sessionSpec(
    'read',
    "Read a session's recent output",
    'prompt session read [<session>] [--cursor <n>] [--limit <n>] [--screen] [--json]',
    ['cursor', 'limit', 'screen'],
    { notes: ['Takes the same reading flags as `prompt terminal read`.'] }
  ),
  sessionSpec(
    'send',
    'Send a message or keys to a session',
    'prompt session send [<session>] [--text <text>] [--enter] [--interrupt] [--wait-submit <seconds>] [--retry-request <id>] [--host <mac>] [--attach <file>] [--json]',
    [...SEND_FLAGS, 'ssh-host', 'attach'],
    {
      flagAliases: { host: 'ssh-host' },
      notes: [
        'Takes the same flags as `prompt terminal send`.',
        '--host runs the send on another Mac over SSH, by its Tailscale name; <session> is then looked up on that Mac. macOS only.',
        '--attach (needs --host) copies a file to ~/prompt-inbox/ on that Mac and adds its path to the end of the text.'
      ],
      examples: [
        'prompt session send app --text "Run the tests" --enter',
        'prompt session send --host m2-pro-1 app --text "Check this" --attach screen.png --enter'
      ]
    }
  ),
  sessionSpec(
    'wait',
    'Wait until a session is idle or has exited',
    'prompt session wait [<session>] --for exit|tui-idle [--timeout-ms <ms>] [--json]',
    ['for', 'timeout-ms']
  ),
  sessionSpec(
    'compact',
    'Send /compact to idle Claude sessions to shrink their conversation',
    'prompt session compact [<session>] [--all-hosts] [--idle <minutes>] [--dry-run] [--json]',
    ['all-hosts', 'idle', 'dry-run'],
    {
      flagAliases: { all: 'all-hosts' },
      notes: [
        'Without <session>, every Claude session on this Mac is looked at, except the one running this command. --all-hosts (or --all) does the same on every online Mac on your Tailscale network over SSH. macOS only.',
        'A session is left alone while it is writing an answer, has text in its input box or a choice open, or runs background work (agents, shells, monitors). Without <session> it is also left alone until it has been quiet for --idle minutes (default 30).',
        '--dry-run lists what would be sent and sends nothing. Each compaction asks the model for a summary, so it uses tokens.'
      ],
      examples: [
        'prompt session compact --dry-run',
        'prompt session compact --all',
        'prompt session compact app'
      ]
    }
  ),
  PROMPT_SESSION_DEDUPE_SPEC,
  PROMPT_TERMINAL_PRUNE_SPEC,
  sessionSpec(
    'restart',
    'Move Claude sessions onto the selected account and continue their work',
    'prompt session restart [<session>] [--all] [--limited] [--broken] [--continue <text>] [--json]',
    ['all', 'limited', 'broken', 'continue'],
    {
      notes: [
        '--all takes every Claude session on this Mac; --limited only those stopped at their usage limit, including ones waiting on the limit picker. --limited alone means --all --limited.',
        '--broken takes the sessions that need help: those whose reopen failed and left a shell (the Retry row, e.g. Launch command failed), plus those stopped at their limit or at the "This session belongs to another account" picker. Each reopens in its own window with its name and workspace. The action column shows why a reopen had failed.',
        'Each session gets what moves it: one already on the selected login only receives the continue line; one on another account folder, or waiting on the limit picker, restarts on the selected account and then receives the line. A session still working restarts after its turn ends.',
        'A session held at the "belongs to another account" picker picks "Copy to <login> and continue" in place when that login is the selected one; otherwise it restarts on the selected account.',
        'Only sessions stopped at their limit receive the line. --continue replaces its wording.',
        'Needs the Prompt window open; it owns the sessions.'
      ],
      examples: [
        'prompt session restart --limited',
        'prompt session restart --broken',
        'prompt session restart --all',
        'prompt session restart app --continue "Carry on with the release checks."'
      ]
    }
  )
]
