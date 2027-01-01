import { useEffect, useState } from 'react'
import { LogIn, RotateCw, Monitor } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { callRuntimeRpc } from '@/runtime/runtime-rpc-client'
import type { ProviderAccountsSnapshot } from '@/runtime/runtime-provider-accounts-client'
import type { ClaudeRateLimitAccountsState } from '../../../../shared/managed-account-types'

// Why short: a computer that is asleep or off must not hold the notice back for long.
const READ_TIMEOUT_MS = 8_000

export type OtherComputerClaudeAccount = { email: string; computers: string[] }

/** The Claude logins one roster can switch to: saved host accounts that are signed in, and System default. */
export function claudeLoginEmails(state: ClaudeRateLimitAccountsState): string[] {
  const emails = state.accounts
    .filter((account) => account.managedAuthRuntime !== 'wsl' && !account.needsSignIn)
    .map((account) => account.email)
  if (state.systemDefaultEmail) {
    emails.push(state.systemDefaultEmail)
  }
  return [...new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean))]
}

/** Logins other computers have that this one lacks, with the computers that have each. */
export function findClaudeAccountsMissingHere(
  here: ClaudeRateLimitAccountsState,
  others: readonly { name: string; state: ClaudeRateLimitAccountsState }[]
): OtherComputerClaudeAccount[] {
  const local = new Set(claudeLoginEmails(here))
  const byEmail = new Map<string, string[]>()
  for (const other of others) {
    for (const email of claudeLoginEmails(other.state)) {
      if (!local.has(email)) {
        byEmail.set(email, [...(byEmail.get(email) ?? []), other.name])
      }
    }
  }
  return [...byEmail.entries()]
    .map(([email, computers]) => ({ email, computers }))
    .sort((a, b) => a.email.localeCompare(b.email))
}

type Result = { name: string; snapshot?: ProviderAccountsSnapshot }
function emails(state: ProviderAccountsSnapshot['codex']) {
  const result = state.accounts.filter((a) => a.managedHomeRuntime !== 'wsl').map((a) => a.email)
  if (state.systemDefault?.email && state.systemDefault.hasAuth) {
    result.push(state.systemDefault.email)
  }
  return new Set(result.map((e) => e.trim().toLowerCase()).filter(Boolean))
}
async function readOtherComputers(): Promise<Result[]> {
  const environments = (await window.api?.runtimeEnvironments?.list()) ?? []
  return Promise.all(
    environments.map(async ({ id, name }) => {
      let timer: number | undefined
      try {
        const snapshot = await Promise.race([
          callRuntimeRpc<ProviderAccountsSnapshot>(
            { kind: 'environment', environmentId: id },
            'accounts.list',
            {},
            { timeoutMs: READ_TIMEOUT_MS, suppressFeatureInteraction: true }
          ),
          new Promise<undefined>((resolve) => {
            timer = window.setTimeout(resolve, READ_TIMEOUT_MS)
          })
        ])
        return { name, snapshot }
      } catch {
        return { name }
      } finally {
        clearTimeout(timer)
      }
    })
  )
}
export function OtherLogins(props: {
  here?: ClaudeRateLimitAccountsState
  codex?: ProviderAccountsSnapshot['codex']
  disabled: boolean
  onLogin: () => void
}): React.JSX.Element {
  const provider = props.here ? 'claude' : 'codex'
  const [results, setResults] = useState<Result[] | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [selected, setSelected] = useState('')
  const [error, setError] = useState(false)
  useEffect(() => {
    let live = true
    setError(false)
    void readOtherComputers()
      .then((rows) => {
        if (live) {
          setResults(rows)
        }
      })
      .catch(() => {
        if (live) {
          setError(true)
          setResults([])
        }
      })
    return () => {
      live = false
    }
  }, [refresh])
  const local = props.here ? new Set(claudeLoginEmails(props.here)) : emails(props.codex!)
  const missing = new Map<string, Set<string>>()
  // Why: 2027-01-01 사용자(m2-ultra-1) 「이거 너무 불필요한 정보같아」. 답이 없는 맥은 줄을 따로
  // 띄우지 않고 그냥 건너뛴다. 다시 읽기로 언제든 다시 묻는다.
  for (const { snapshot } of results ?? []) {
    if (!snapshot?.[provider] || snapshot.failedProviders?.includes(provider)) {
      continue
    }
    for (const email of provider === 'claude'
      ? claudeLoginEmails(snapshot.claude)
      : emails(snapshot.codex)) {
      if (!local.has(email)) {
        const names = missing.get(email) ?? new Set<string>()
        names.add(name)
        missing.set(email, names)
      }
    }
  }
  return (
    <div className="space-y-2 text-xs" data-prompt-other-computers={provider}>
      <div className="flex items-center gap-2">
        <Monitor className="size-3.5" />
        {translate('prompt.login.others', 'Accounts on other computers')}
        <button
          type="button"
          className="ml-auto inline-flex items-center gap-1"
          disabled={!results}
          onClick={() => {
            setResults(null)
            setRefresh((n) => n + 1)
          }}
        >
          <RotateCw className="size-3" />
          {translate('prompt.login.refresh', 'Reload')}
        </button>
      </div>
      {!results ? (
        <p>{translate('prompt.login.loading', 'Reading accounts…')}</p>
      ) : error ? (
        <p>{translate('prompt.login.error', 'Could not read the computer list.')}</p>
      ) : !missing.size ? (
        <p>{translate('prompt.login.empty', 'No accounts only on other Macs')}</p>
      ) : null}
      {[...missing].map(([email, names]) => (
        <div
          key={email}
          className="flex items-center gap-3 rounded-md border border-border/70 px-3 py-2.5"
        >
          <span className="min-w-0 flex-1 truncate">
            {email}　{[...names].join(', ')}
          </span>
          <button
            type="button"
            className="inline-flex items-center gap-1"
            disabled={props.disabled}
            onClick={() => {
              setSelected(email)
              props.onLogin()
            }}
          >
            <LogIn className="size-3" />
            {translate('prompt.login.add', 'Sign in on this Mac')}
          </button>
        </div>
      ))}
      {selected && !local.has(selected) && (
        <p>
          {translate('prompt.login.target', 'Choose {{email}} in the sign-in window.', {
            email: selected
          })}
        </p>
      )}
    </div>
  )
}
