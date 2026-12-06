import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  STAGED_STARTUP_COMMAND_STALE_MS,
  discardStagedStartupCommand,
  stageStartupCommand,
  startupStagingFailureNotice,
  sweepStaleStagedStartupCommands
} from './startup-command-staging'

import { TYPED_STARTUP_LINE_PROMPT_BUDGET_BYTES } from './startup-line-prompt-carry'

let directory: string

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'orca-staging-test-'))
})

afterEach(() => {
  rmSync(directory, { recursive: true, force: true })
})

function stage(command: string, shellPath = '/bin/zsh', platform: NodeJS.Platform = 'darwin') {
  return stageStartupCommand({ command, shellPath, platform, directory })
}

describe('stageStartupCommand', () => {
  it('types exactly 512 bytes, stages 513', () => {
    expect(stage('a'.repeat(512)).delivery).toBe('typed')
    expect(stage('a'.repeat(513)).delivery).toBe('staged')
  })

  it('types the line-clearing prefix and a command at the byte budget directly', () => {
    const command = `\x15${'a'.repeat(TYPED_STARTUP_LINE_PROMPT_BUDGET_BYTES)}`
    expect(stage(command)).toEqual({ command, delivery: 'typed' })
    expect(readdirSync(directory)).toEqual([])
  })

  it.each([
    ['/bin/zsh', (path: string) => `. '${path}'`],
    ['/bin/fish', (path: string) => `eval (string collect < '${path}')`]
  ] as const)(
    'keeps the line-clearing prefix outside the script in %s',
    (shellPath, invocation) => {
      const body = `claude '${'x'.repeat(TYPED_STARTUP_LINE_PROMPT_BUDGET_BYTES)}'`
      const staged = stage(`\x15${body}`, shellPath)
      expect(staged.delivery).toBe('staged')
      expect(staged.scriptPath).toBeDefined()
      const scriptPath = staged.scriptPath!
      expect(staged.command).toBe(`\x15${invocation(scriptPath)}`)
      expect(readFileSync(scriptPath, 'utf8')).toBe(`command rm -f -- '${scriptPath}'\n${body}\n`)
    }
  )

  // 2026-12-05 m2-pro-3: 계정 전환 다시 열기가 Ctrl-U 두 개를 단 명령을 보내, 스크립트 2번째 줄이
  // `^Uclaude …` 가 되어 「command not found」로 실패했다.
  it('drops every leading line-clearing byte from the script', () => {
    const body = `claude --resume '${'x'.repeat(TYPED_STARTUP_LINE_PROMPT_BUDGET_BYTES)}'`
    const onLeadingControlByte = vi.fn()
    const staged = stageStartupCommand({
      command: `\x15\x15${body}\r`,
      shellPath: '/bin/zsh',
      platform: 'darwin',
      directory,
      onLeadingControlByte
    })
    expect(staged.delivery).toBe('staged')
    const scriptPath = staged.scriptPath!
    expect(staged.command).toBe(`\x15. '${scriptPath}'`)
    expect(readFileSync(scriptPath, 'utf8')).toBe(`command rm -f -- '${scriptPath}'\n${body}\n`)
    expect(onLeadingControlByte).not.toHaveBeenCalled()
  })

  it('types a short line with a doubled line-clearing prefix as it came', () => {
    const command = '\x15\x15claude --resume abc'
    expect(stage(command)).toEqual({ command, delivery: 'typed' })
    expect(readdirSync(directory)).toEqual([])
  })

  it('reports a leading script control byte without disclosing the command', () => {
    const onLeadingControlByte = vi.fn(() => expect(readdirSync(directory)).toEqual([]))
    const body = `\x1bclaude 'sensitive\x15argument'\x15`
    const staged = stageStartupCommand({
      command: `\x15${body}`,
      shellPath: '/bin/zsh',
      platform: 'darwin',
      directory,
      onLeadingControlByte
    })
    expect(onLeadingControlByte.mock.calls).toEqual([[]])
    const scriptPath = staged.scriptPath!
    expect(readFileSync(scriptPath, 'utf8')).toBe(`command rm -f -- '${scriptPath}'\n${body}\n`)
  })

  it('does not stage or change the command on Windows', () => {
    const command = `\x15claude '${'a'.repeat(TYPED_STARTUP_LINE_PROMPT_BUDGET_BYTES)}'`
    expect(stage(command, '/bin/bash', 'win32')).toEqual({ command, delivery: 'typed' })
    expect(readdirSync(directory)).toEqual([])
  })

  it('measures bytes, not characters', () => {
    expect(stage('é'.repeat(257)).delivery).toBe('staged')
  })

  it('ignores a trailing submit byte when measuring', () => {
    expect(stage(`${'a'.repeat(512)}\n`).delivery).toBe('typed')
    expect(stage(`${'a'.repeat(512)}\r\n`).delivery).toBe('typed')
  })

  it.each([['\n'], ['\r'], ['\t'], ['\x1b'], ['\x03'], ['\x7f']])(
    'stages a short line carrying control byte %j',
    (byte) => {
      expect(stage(`claude 'a${byte}b'`).delivery).toBe('staged')
    }
  )

  it('writes a 0600 script whose body is exactly the command, and types a sourcing line', () => {
    const command = `claude '${'x'.repeat(600)}'`
    const staged = stage(`${command}\n`)
    expect(staged.delivery).toBe('staged')
    expect(staged.scriptPath).toBeDefined()
    const scriptPath = staged.scriptPath!
    expect(staged.command).toBe(`. '${scriptPath}'`)
    expect(statSync(scriptPath).mode & 0o777).toBe(0o600)
    expect(readFileSync(scriptPath, 'utf8')).toBe(`command rm -f -- '${scriptPath}'\n${command}\n`)
  })

  // Why: ksh runs a sourced file's commands in the shell's own process group, so Ctrl-Z is lost.
  it.each([['/bin/ksh'], ['/usr/bin/mksh']])(
    'runs a long Orca-built line through /bin/sh in %s, and types a short one as is',
    (shellPath) => {
      const staged = stageStartupCommand({
        command: `claude '${'x'.repeat(600)}'`,
        shellPath,
        orcaBuiltLine: true,
        platform: 'darwin',
        directory
      })
      expect(staged.command).toBe(`/bin/sh '${staged.scriptPath}'`)
      const command = `claude 'wow!! great'`
      expect(
        stageStartupCommand({
          command,
          shellPath,
          orcaBuiltLine: true,
          platform: 'darwin',
          directory
        })
      ).toEqual({ command, delivery: 'typed' })
    }
  )

  it.each([['/bin/ksh'], ['/usr/bin/mksh']])(
    'types a long command the user wrote as it always was in %s',
    (shellPath) => {
      const command = 'a'.repeat(600)
      expect(stage(command, shellPath)).toEqual({ command, delivery: 'typed' })
      expect(readdirSync(directory)).toEqual([])
    }
  )

  // Measured: tcsh typed `'fix C:'"\\"'dir'` as `fix C:\\dir` and expanded `!!` in `'wow!! great'`.
  it.each([['/bin/tcsh'], ['/usr/bin/nu'], [undefined]])(
    'stages even a short Orca-built line for a shell that cannot source it (%s)',
    (shellPath) => {
      const command = `claude 'wow!! great'`
      const staged = stageStartupCommand({
        command,
        shellPath,
        orcaBuiltLine: true,
        platform: 'darwin',
        directory
      })
      expect(staged.command).toBe(`/bin/sh '${staged.scriptPath}'`)
      expect(readFileSync(staged.scriptPath!, 'utf8')).toContain(`\n${command}\n`)
    }
  )

  // Why: behind `/bin/sh` the agent is not the shell's own job, and a pasted prompt waits on that.
  it.each([['/bin/tcsh'], ['/usr/bin/nu'], [undefined]])(
    'types a short plain Orca-built line as is for a shell that cannot source it (%s)',
    (shellPath) => {
      const command = `claude '--dangerously-skip-permissions' '--model' 'claude-opus-5-5[1m]'`
      expect(
        stageStartupCommand({
          command,
          shellPath,
          orcaBuiltLine: true,
          platform: 'darwin',
          directory
        })
      ).toEqual({ command, delivery: 'typed' })
      expect(readdirSync(directory)).toEqual([])
    }
  )

  it.each([[`claude 'it'\\''s'`], ['claude "x"'], ["claude '$HOME'"], ["claude 'a`b'"]])(
    'stages a short Orca-built line tcsh would not read literally: %s',
    (command) => {
      const staged = stageStartupCommand({
        command,
        shellPath: '/bin/tcsh',
        orcaBuiltLine: true,
        platform: 'darwin',
        directory
      })
      expect(staged.command).toBe(`/bin/sh '${staged.scriptPath}'`)
    }
  )

  // Why: a quick command or --command written for tcsh or nu is not sh syntax.
  it.each([['/bin/tcsh'], ['/usr/bin/nu'], [undefined]])(
    'types a command the user wrote as it always was in a shell that cannot source it (%s)',
    (shellPath) => {
      const command = `foreach f (*.log)\n  echo $f\nend`
      const staged = stageStartupCommand({ command, shellPath, platform: 'darwin', directory })
      expect(staged).toEqual({ command, delivery: 'typed' })
      expect(readdirSync(directory)).toEqual([])
    }
  )

  it('types the full command and says so when the script cannot be written', () => {
    const command = `\x15${'a'.repeat(600)}`
    const staged = stageStartupCommand({
      command,
      shellPath: '/bin/bash',
      platform: 'linux',
      directory: join(directory, 'missing')
    })
    expect(staged.command).toBe(command)
    expect(staged.delivery).toBe('typed-after-stage-failed')
    expect(staged.failure).toMatch(/ENOENT/)
    expect(startupStagingFailureNotice(staged)).toContain('typed it in full')
    expect(staged.scriptPath).toBeUndefined()
  })
})

describe('discardStagedStartupCommand', () => {
  it('removes a script the shell never sourced', () => {
    const staged = stage('a'.repeat(600))
    discardStagedStartupCommand(staged)
    expect(readdirSync(directory)).toEqual([])
  })
})

describe('sweepStaleStagedStartupCommands', () => {
  it('removes only staged scripts older than an hour, under the current and old prefix', () => {
    const now = Date.now()
    const stale = join(directory, 'prompt-launch-aaaa.sh')
    const staleLegacy = join(directory, 'orca-launch-aaaa.sh')
    const fresh = join(directory, 'prompt-launch-bbbb.sh')
    const freshLegacy = join(directory, 'orca-launch-bbbb.sh')
    const unrelated = join(directory, 'something-else.sh')
    for (const path of [stale, staleLegacy, fresh, freshLegacy, unrelated]) {
      writeFileSync(path, '')
    }
    const staleSeconds = (now - STAGED_STARTUP_COMMAND_STALE_MS - 1000) / 1000
    for (const path of [stale, staleLegacy, unrelated]) {
      utimesSync(path, staleSeconds, staleSeconds)
    }
    sweepStaleStagedStartupCommands({ directory, now })
    expect(readdirSync(directory).sort()).toEqual([
      'orca-launch-bbbb.sh',
      'prompt-launch-bbbb.sh',
      'something-else.sh'
    ])
  })
})
