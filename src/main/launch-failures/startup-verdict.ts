import { AGENT_START_GRACE_MS, findMissingCommandLine } from '../agent-turn-idle-verdict'

const IMMEDIATE_EXIT_MS = 10_000

export type StartupFailureReason = 'command-missing' | 'never-started' | 'exited-early'

type StartupEvidence = {
  commandName: string
  sentAt: number
  startedAt: number | null
  foreground: 'agent' | 'shell' | 'other' | 'unknown'
  outputSinceStart: readonly string[]
  exitCode?: number
  userIntervened: boolean
}

export type StartupVerdict =
  | { kind: 'watch' }
  | { kind: 'complete' }
  | { kind: 'cancel' }
  | { kind: 'failed'; reason: StartupFailureReason }

/** 현재 시작 시도에서 이 명령을 거절한 셸의 출력만 확인한다. */
function shellRefusedCommand(output: readonly string[], commandName: string): boolean {
  if (!commandName || /\s/.test(commandName)) {
    return false
  }

  const expected = commandName.split(/[/\\]/).at(-1)
  const refused = output.slice(-6).filter((line) => {
    const match =
      line.match(/:\s+command not found:\s+(\S+)\s*$/i) ??
      line.match(/:\s+(\S+):\s+(?:command )?not found\s*$/i) ??
      line.match(/unknown command:\s+(\S+)\s*$/i) ??
      line.match(
        /^\s*['"]?([^\s'"]+)['"]?\s+is not recognized as an internal or external command/i
      ) ??
      line.match(/the term ['"]([^'"]+)['"] is not recognized as the name of a cmdlet/i)
    return match?.[1]?.split(/[/\\]/).at(-1) === expected
  })

  return findMissingCommandLine(refused, [expected ?? commandName]) !== null
}

export function judgeStartup(evidence: StartupEvidence, now: number): StartupVerdict {
  if (evidence.userIntervened) {
    return { kind: 'cancel' }
  }

  if (evidence.startedAt !== null) {
    if (evidence.foreground === 'shell') {
      return now - evidence.startedAt < IMMEDIATE_EXIT_MS && evidence.exitCode !== 0
        ? { kind: 'failed', reason: 'exited-early' }
        : { kind: 'complete' }
    }
    return now - evidence.startedAt >= IMMEDIATE_EXIT_MS ? { kind: 'complete' } : { kind: 'watch' }
  }

  if (evidence.foreground === 'agent') {
    return { kind: 'watch' }
  }
  if (
    evidence.foreground === 'shell' &&
    shellRefusedCommand(evidence.outputSinceStart, evidence.commandName)
  ) {
    return { kind: 'failed', reason: 'command-missing' }
  }

  return now - evidence.sentAt >= AGENT_START_GRACE_MS
    ? { kind: 'failed', reason: 'never-started' }
    : { kind: 'watch' }
}
