import type { ClaudeManagedAccountSummary } from '../../shared/managed-account-types'
import { getClaudeWslSelectionKey } from './runtime-selection'

export type ClaudeAccountIdentityCandidate = {
  email: string | null
  organizationUuid: string | null
  managedAuthRuntime: 'host' | 'wsl'
  wslDistro: string | null
}

function normalizeEmail(value: string | null | undefined): string | null {
  const trimmed = value?.trim().toLowerCase()
  return trimmed ? trimmed : null
}

function normalizeOrganizationUuid(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

function runtimeScopeKey(
  runtime: 'host' | 'wsl' | undefined,
  wslDistro: string | null | undefined
): string {
  // Legacy accounts without a runtime field belong to the host.
  const normalizedRuntime = runtime ?? 'host'
  return normalizedRuntime === 'wsl' ? `wsl:${getClaudeWslSelectionKey(wslDistro)}` : 'host'
}

// Organizations and runtime scopes have separate accounts even when emails match.
export function findDuplicateClaudeAccount(
  accounts: readonly ClaudeManagedAccountSummary[],
  candidate: ClaudeAccountIdentityCandidate
): ClaudeManagedAccountSummary | null {
  const email = normalizeEmail(candidate.email)
  if (!email) {
    return null
  }
  const organizationUuid = normalizeOrganizationUuid(candidate.organizationUuid)
  const scope = runtimeScopeKey(candidate.managedAuthRuntime, candidate.wslDistro)
  return (
    accounts.find(
      (account) =>
        normalizeEmail(account.email) === email &&
        normalizeOrganizationUuid(account.organizationUuid) === organizationUuid &&
        runtimeScopeKey(account.managedAuthRuntime, account.wslDistro) === scope
    ) ?? null
  )
}

/** Created order determines which account stays when a duplicate is removed. */
export function markDuplicateClaudeAccounts(
  accounts: readonly ClaudeManagedAccountSummary[]
): ClaudeManagedAccountSummary[] {
  const kept: ClaudeManagedAccountSummary[] = []
  const duplicates = new Map<string, string>()
  for (const account of [...accounts].sort((a, b) => a.createdAt - b.createdAt)) {
    // A stale saved identity or a folder borrowing System default is not its own confirmed login.
    if (account.needsSignIn || account.runsOnSystemDefault) {
      continue
    }
    const earlier = findDuplicateClaudeAccount(kept, {
      email: account.email,
      organizationUuid: account.organizationUuid ?? null,
      managedAuthRuntime: account.managedAuthRuntime ?? 'host',
      wslDistro: account.wslDistro ?? null
    })
    if (earlier) {
      duplicates.set(account.id, earlier.id)
    } else {
      kept.push(account)
    }
  }
  return accounts.map((account) => {
    const duplicateOf = duplicates.get(account.id)
    return duplicateOf ? { ...account, duplicateOf } : account
  })
}
