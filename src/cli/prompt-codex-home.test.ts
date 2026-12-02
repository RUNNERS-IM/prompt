import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { main } from './index'

describe('prompt codex home', () => {
  let root: string
  let userData: string
  let systemHome: string
  let output: ReturnType<typeof vi.spyOn>
  let stderr: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'prompt-codex-home-'))
    userData = join(root, 'prompt')
    systemHome = join(root, '.codex')
    mkdirSync(userData)
    mkdirSync(systemHome)
    vi.stubEnv('ORCA_USER_DATA_PATH', userData)
    vi.stubEnv('HOME', root)
    vi.stubEnv('USERPROFILE', root)
    output = vi.spyOn(process.stdout, 'write').mockReturnValue(true)
    stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    rmSync(root, { recursive: true, force: true })
  })

  it('prints the system home when Prompt settings are missing or unreadable', async () => {
    await main(['codex', 'home'], root, 'prompt')
    writeFileSync(join(userData, 'orca-data.json'), '{')
    await main(['codex', 'home'], root, 'prompt')
    expect(output.mock.calls).toEqual([[`${systemHome}\n`], [`${systemHome}\n`]])
    expect(stderr).not.toHaveBeenCalled()
  })

  it('warns and prints the default when the selected account is missing', async () => {
    writeFileSync(
      join(userData, 'orca-data.json'),
      JSON.stringify({
        settings: { activeCodexManagedAccountId: 'gone', codexManagedAccounts: [] }
      })
    )
    await main(['codex', 'home'], root, 'prompt')
    expect(output).toHaveBeenCalledWith(`${systemHome}\n`)
    expect(stderr).toHaveBeenCalledTimes(1)
  })

  it('uses the persisted account home and prepares system settings and instructions', async () => {
    const accountHome = join(userData, 'codex-accounts', 'account', 'home')
    mkdirSync(accountHome, { recursive: true })
    writeFileSync(join(accountHome, '.orca-managed-home'), 'account')
    writeFileSync(join(accountHome, 'auth.json'), 'fixture account credentials')
    writeFileSync(join(systemHome, 'auth.json'), 'fixture system credentials')
    writeFileSync(join(systemHome, 'config.toml'), 'model = "fixture-model"\n')
    writeFileSync(join(systemHome, 'AGENTS.md'), '시험 규칙\n')
    writeFileSync(
      join(userData, 'orca-data.json'),
      JSON.stringify({
        settings: {
          activeCodexManagedAccountIdsByRuntime: { host: 'account', wsl: {} },
          codexManagedAccounts: [{ id: 'account', managedHomePath: accountHome }]
        }
      })
    )
    await main(['codex', 'home'], root, 'prompt')
    expect(output).toHaveBeenCalledWith(`${accountHome}\n`)
    expect(readFileSync(join(accountHome, 'config.toml'), 'utf8')).toContain('fixture-model')
    expect(readFileSync(join(accountHome, 'AGENTS.md'), 'utf8')).toBe('시험 규칙\n')
    expect(readFileSync(join(accountHome, 'auth.json'), 'utf8')).toBe('fixture account credentials')
    expect(readFileSync(join(systemHome, 'auth.json'), 'utf8')).toBe('fixture system credentials')
  })
})
