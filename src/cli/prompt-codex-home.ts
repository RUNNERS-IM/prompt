import { join } from 'node:path'
import { getDefaultUserDataPath } from './runtime-client'
import { getActiveProfileStateLocation } from './profile-state-location'
import { acquireProfileStateRuntimeAdmission } from '../main/persistence/profile-state/profile-state-access'
import { readOfflineProfileSettings } from '../main/persistence/profile-state/profile-state-offline-settings'
import { DEFAULT_LOCAL_ORCA_PROFILE_ID } from '../shared/orca-profiles'
import { normalizeCodexRuntimeSelection } from '../main/codex-accounts/runtime-selection'
import { resolveHostCodexManagedHomeVerdict } from '../main/codex-accounts/host-codex-managed-home-ownership'
import { syncSystemConfigIntoManagedCodexHome } from '../main/codex/codex-config-mirror'
import { getCodexConfigSyncStatus } from '../main/codex/config-sync-stall'
import {
  getSystemCodexHomePath,
  syncSystemCodexResourcesIntoManagedHome
} from '../main/codex/codex-home-paths'
import type { GlobalSettings } from '../shared/global-settings-types'

export function printSelectedCodexHome(): void {
  const userDataPath = getDefaultUserDataPath()
  const systemHome = getSystemCodexHomePath()
  const settings = readAccountSettings(userDataPath)
  const selected = normalizeCodexRuntimeSelection(settings ?? {}).host
  if (!selected) {
    process.stdout.write(`${systemHome}\n`)
    return
  }

  const account = Array.isArray(settings?.codexManagedAccounts)
    ? settings.codexManagedAccounts.find((item) => item?.id === selected)
    : undefined
  const managedHome = account?.managedHomePath
  const verdict =
    typeof managedHome === 'string' && account?.managedHomeRuntime !== 'wsl'
      ? resolveHostCodexManagedHomeVerdict({
          candidatePath: managedHome,
          managedAccountsRoot: join(userDataPath, 'codex-accounts'),
          systemCodexHomePath: systemHome,
          expectedAccountId: selected
        })
      : { kind: 'untrusted' as const }

  if (verdict.kind === 'indeterminate') {
    throw new Error('선택한 Codex 계정 폴더를 읽을 수 없습니다.')
  }
  if (verdict.kind === 'untrusted' || !managedHome) {
    process.stderr.write('선택한 Codex 계정 폴더를 찾을 수 없어 시스템 기본을 사용합니다.\n')
    process.stdout.write(`${systemHome}\n`)
    return
  }

  // Use the same setup as Prompt launches. The account's auth.json stays in its own home.
  const homes = { runtimeHomePath: verdict.homePath, systemHomePath: systemHome }
  syncSystemCodexResourcesIntoManagedHome(verdict.homePath)
  syncSystemConfigIntoManagedCodexHome(homes)
  if (getCodexConfigSyncStatus(homes).state === 'stalled') {
    throw new Error('선택한 Codex 계정에 시스템 설정을 반영하지 못했습니다.')
  }
  process.stdout.write(`${managedHome}\n`)
}

function readAccountSettings(userDataPath: string): Partial<GlobalSettings> | undefined {
  try {
    const admission = acquireProfileStateRuntimeAdmission(userDataPath)
    try {
      const location = getActiveProfileStateLocation(userDataPath) ?? {
        dataFile: join(userDataPath, 'orca-data.json'),
        databaseFile: join(userDataPath, 'profile-state.db'),
        profileId: DEFAULT_LOCAL_ORCA_PROFILE_ID
      }
      const settings = readOfflineProfileSettings(location)
      return settings && typeof settings === 'object'
        ? (settings as Partial<GlobalSettings>)
        : undefined
    } finally {
      admission.release()
    }
  } catch {
    return undefined
  }
}
