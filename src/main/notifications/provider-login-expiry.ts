import { Notification, app } from 'electron'
import type { GlobalSettings } from '../../shared/global-settings-types'
import type { ProviderRateLimits } from '../../shared/rate-limit-types'
import { isCodexAuthError } from '../../shared/codex-auth-errors'
import type { RateLimitService } from '../rate-limits/service'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { RuntimeMachineName } from '../runtime/runtime-machine-name'

type Provider = 'claude' | 'codex' | 'gemini'
const labels: Record<Provider, string> = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini' }

function isLoginExpired(provider: Provider, usage: ProviderRateLimits | null): boolean {
  if (!usage || usage.status === 'ok' || usage.status === 'fetching') {
    return false
  }
  if (provider === 'codex') {
    return isCodexAuthError(usage.error)
  }
  return (
    usage.usageMetadata?.failureKind === 'stale-token' ||
    /\b401\b|\b(?:credentials|login|access token) (?:has )?expired\b/i.test(usage.error ?? '')
  )
}

export function observeProviderLoginExpiry(
  usageService: Pick<RateLimitService, 'onStateChange'>,
  getSettings: () => GlobalSettings,
  runtime: Pick<
    OrcaRuntimeService,
    'listTerminals' | 'isTerminalRunningSettledPromptAgent' | 'sendTerminalAgentPrompt'
  >
): () => void {
  const machine = new RuntimeMachineName(() => getSettings().machineName)
  const notified = new Set<string>()
  return usageService.onStateChange((state) => {
    const settings = getSettings()
    const keys = {
      claude:
        settings.activeClaudeManagedAccountIdsByRuntime?.host ??
        settings.activeClaudeManagedAccountId,
      codex:
        settings.activeCodexManagedAccountIdsByRuntime?.host ??
        settings.activeCodexManagedAccountId,
      gemini: null
    }
    for (const provider of ['claude', 'codex', 'gemini'] as const) {
      if (
        (provider === 'claude' && state.claudeTarget.runtime !== 'host') ||
        (provider === 'codex' && state.codexTarget.runtime !== 'host')
      ) {
        continue
      }
      const usage = state[provider]
      const key = `${provider}:${keys[provider] ?? 'system'}`
      if (usage?.status === 'ok') {
        notified.delete(key)
      } else if (
        settings.notifications.enabled &&
        settings.notifications.agentLoginExpired !== false &&
        !notified.has(key) &&
        isLoginExpired(provider, usage)
      ) {
        notified.add(key)
        const label = labels[provider]
        const notice = `Prompt에서 ${label} 로그인이 만료됐습니다. 계정 메뉴에서 다시 로그인해 주세요.`
        if (Notification.isSupported()) {
          const korean = app.getLocale().startsWith('ko')
          new Notification({
            title: `Prompt · ${label}`,
            body: korean ? notice : `${label} login expired. Sign in again from the account menu.`,
            silent: settings.notifications.customSoundId === 'none'
          }).show()
        }
        void notifyManagementSession(machine, runtime, notice).catch(() => {
          console.warn('[agent-login] 관리 세션에 로그인 만료를 알리지 못했습니다.')
        })
      }
    }
  })
}

async function notifyManagementSession(
  machine: RuntimeMachineName,
  runtime: Parameters<typeof observeProviderLoginExpiry>[2],
  notice: string
): Promise<void> {
  await machine.ready()
  const name = `[RUNNERS] ${machine.read()}`
  const { terminals } = await runtime.listTerminals(undefined, 500)
  const matching = terminals.filter(
    (terminal) =>
      terminal.connected && terminal.writable && (terminal.tabName ?? terminal.title) === name
  )
  if (
    matching.length === 1 &&
    (await runtime.isTerminalRunningSettledPromptAgent(matching[0].handle))
  ) {
    await runtime.sendTerminalAgentPrompt(matching[0].handle, notice, { inputKind: 'driving' })
  }
}
