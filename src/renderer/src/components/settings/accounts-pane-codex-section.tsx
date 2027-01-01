import { isCodexSystemDefaultTwin } from './accounts-pane-runtime'
import { OtherLogins } from './claude-accounts-on-other-computers'
import { AccountRowUsage } from './account-row-usage'
import { ArrowLeftRight, AlertTriangle, Loader2, Plus, X } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { PROMPT_SIMPLE_SETTINGS } from '@/lib/prompt-hidden-settings'
import { selectCodexProviderAccount } from '@/runtime/runtime-provider-accounts-client'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Label } from '../ui/label'
import { OpenAIIcon } from '../status-bar/icons'
import { CodexLoginLinkNotice } from './CodexLoginLinkNotice'
import { SearchableSetting } from './SearchableSetting'
import { getAccountsCodexSearchEntries } from './accounts-search'
import { getCodexSystemDefaultSubtitle } from './accounts-pane-runtime'
import type { AccountsPaneSectionModel } from './accounts-pane-types'
import { renderCodexAccountRow } from './accounts-pane-codex-account-row'
import { addCodexAccountOnHost } from '@/runtime/runtime-host-account-sign-in-client'
import { HostAccountSignInPrompt } from './HostAccountSignInPrompt'
import {
  accountAdditionShownInPrompt,
  cancelAccountAddition,
  trackAccountAddition
} from './account-add-cancel-target'

export function renderCodexAccountsSection(model: AccountsPaneSectionModel): React.JSX.Element {
  const {
    accountRuntime,
    accountRuntimeSentenceLabel,
    accountRuntimeUnavailable,
    activeCodexAccountId,
    activeCodexAuthWarning,
    codexAction,
    codexAccounts,
    codexConfigSync,
    codexConfigSyncWarning,
    isRemoteAccountScope,
    remoteAccountScopeNotice,
    runCodexAccountAction,
    accountOwner,
    systemCodexActive,
    systemCodexIdentity,
    systemCodexMissingSignIn,
    systemCodexNeedsSignIn,
    visibleCodexAccounts,
    wslCapabilitiesLoading
  } = model
  const addLocalCodex = () =>
    void runCodexAccountAction('adding', () =>
      trackAccountAddition('codex', accountOwner, () =>
        // Run remote login on the account owner rather than this device.
        accountOwner.kind === 'environment'
          ? addCodexAccountOnHost(accountOwner)
          : window.api.codexAccounts.add({
              runtime: accountRuntime.runtime,
              wslDistro: accountRuntime.wslDistro,
              ...(PROMPT_SIMPLE_SETTINGS && accountRuntime.runtime === 'host'
                ? { deviceAuth: true }
                : {})
            })
      )
    )
  return (
    <section key="codex-accounts" id="accounts-codex" className="space-y-4 scroll-mt-6">
      <div className="space-y-1" data-prompt-group-title={PROMPT_SIMPLE_SETTINGS ? '' : undefined}>
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          {PROMPT_SIMPLE_SETTINGS ? (
            translate('auto.components.settings.AccountsPane.3180536c7a', 'Codex accounts')
          ) : (
            <>
              <OpenAIIcon size={16} />
              {translate('auto.components.settings.AccountsPane.ef91cfa06b', 'Codex')}
            </>
          )}
        </h3>
        <p className="text-xs text-muted-foreground">
          {PROMPT_SIMPLE_SETTINGS
            ? translate(
                'prompt.settings.account.codexDescription',
                'Use your system Codex login or add Codex accounts to switch between them on this Mac.'
              )
            : translate(
                'auto.components.settings.AccountsPane.cedfab35ab',
                'Optional. Orca can use your normal Codex login; add accounts only if you want quick switching in Orca.'
              )}
        </p>
        {!PROMPT_SIMPLE_SETTINGS && (
          <p className="text-xs text-muted-foreground">
            {isRemoteAccountScope
              ? translate(
                  'auto.components.settings.AccountsPane.remoteScopeAuthContext',
                  'Each account keeps its own sign-in context on {{value0}}.',
                  { value0: accountRuntimeSentenceLabel }
                )
              : translate(
                  'auto.components.settings.AccountsPane.340d6f7a85',
                  'Each account keeps its own local sign-in context in Orca. Account auth stays on this device.'
                )}
          </p>
        )}
      </div>

      <SearchableSetting
        title={translate('auto.components.settings.AccountsPane.3180536c7a', 'Codex accounts')}
        description={translate(
          'auto.components.settings.AccountsPane.d0d53b7eb0',
          'Manage which Codex account Orca uses for live rate limit fetching.'
        )}
        // Index every nested Codex control here so searches cannot render a matching header with an empty body.
        keywords={[
          translate(
            'prompt.settings.account.keywords',
            'login sign in email account usage limit plan'
          ),
          ...getAccountsCodexSearchEntries().flatMap((entry) => [
            entry.title,
            entry.description ?? '',
            ...(entry.keywords ?? [])
          ])
        ]}
        className="space-y-3 py-2"
      >
        {/* Keep a stable anchor for status-bar account-switcher deep links. */}
        {activeCodexAuthWarning && !systemCodexMissingSignIn && !systemCodexNeedsSignIn ? (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {systemCodexMissingSignIn
                ? translate(
                    'auto.components.settings.AccountsPane.codexSystemDefaultNeedsSignIn',
                    'No Codex sign-in was found for {{value0}}.',
                    { value0: accountRuntimeSentenceLabel }
                  )
                : activeCodexAccountId
                  ? translate(
                      'auto.components.settings.AccountsPane.75ca9b718e',
                      'Codex reported that the active account needs a fresh sign-in. Re-authenticate it before starting new Codex sessions.'
                    )
                  : translate(
                      'auto.components.settings.AccountsPane.e4a28e8894',
                      'Codex reported that the {{value0}} login needs a fresh sign-in. Sign in again before starting new Codex sessions.',
                      { value0: accountRuntimeSentenceLabel }
                    )}
            </span>
          </div>
        ) : null}
        {codexConfigSyncWarning ? (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {codexConfigSyncWarning === 'managed-home-unavailable'
                ? translate(
                    'auto.components.settings.AccountsPane.codexConfigSyncManagedHomeUnavailable',
                    'Orca could not read this account’s Codex files just now, so settings may not be syncing. This usually clears on its own — antivirus or a backup tool briefly locks them.'
                  )
                : codexConfigSyncWarning === 'missing-source'
                  ? translate(
                      'auto.components.settings.AccountsPane.codexConfigSyncMissingSource',
                      'Codex is still using the settings it last synced because {{value0}} is missing. Restore that file to resume syncing.',
                      { value0: codexConfigSync?.systemConfigPath ?? '' }
                    )
                  : codexConfigSyncWarning === 'blank-source'
                    ? translate(
                        'auto.components.settings.AccountsPane.codexConfigSyncBlankSource',
                        'Codex is still using the settings it last synced because {{value0}} is empty. That is expected while a synced folder finishes downloading.',
                        { value0: codexConfigSync?.systemConfigPath ?? '' }
                      )
                    : translate(
                        'auto.components.settings.AccountsPane.codexConfigSyncUnreadableSource',
                        "Codex is still using the settings it last synced because {{value0}} could not be read. Check that file's permissions.",
                        { value0: codexConfigSync?.systemConfigPath ?? '' }
                      )}
            </span>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <Label>
              {translate('auto.components.settings.AccountsPane.94d351af4a', 'Accounts')}
            </Label>
            <p className="text-xs text-muted-foreground">
              {isRemoteAccountScope
                ? translate(
                    'accounts.remoteScopeAccountsAddHere',
                    'Showing accounts managed by {{value0}}. New accounts sign in there; you finish in this device’s browser.',
                    { value0: accountRuntimeSentenceLabel }
                  )
                : translate(
                    'auto.components.settings.AccountsPane.c0a52abfc5',
                    'Showing accounts for {{value0}}. New accounts are added there.',
                    { value0: accountRuntimeSentenceLabel }
                  )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              onClick={() => addLocalCodex()}
              disabled={
                codexAction !== 'idle' || wslCapabilitiesLoading || accountRuntimeUnavailable
              }
              className="gap-1.5"
            >
              {codexAction === 'adding' ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Plus className="size-3" />
              )}
              {PROMPT_SIMPLE_SETTINGS
                ? translate('prompt.settings.account.addCodex', 'Add Codex account')
                : translate('auto.components.settings.AccountsPane.b0e948a4f9', 'Add Account')}
            </Button>
            {/* Follow the running addition; hide Cancel only when its server prompt already offers it. */}
            {codexAction === 'adding' && !accountAdditionShownInPrompt('codex', accountOwner) ? (
              <Button
                variant="ghost"
                size="xs"
                onClick={() =>
                  void cancelAccountAddition('codex', () =>
                    window.api.codexAccounts.cancelPendingLogin()
                  )
                }
                className="gap-1.5"
              >
                <X />
                {translate('auto.components.settings.AccountsPane.dbb9626ed1', 'Cancel')}
              </Button>
            ) : null}
          </div>
        </div>
        {remoteAccountScopeNotice}
        {/* Local login links cannot describe the selected server’s sign-in. */}
        {isRemoteAccountScope ? (
          <HostAccountSignInPrompt
            owner={accountOwner}
            provider="codex"
            hostLabel={accountRuntimeSentenceLabel}
          />
        ) : (
          <CodexLoginLinkNotice />
        )}

        <div className="space-y-2">
          {!visibleCodexAccounts.some(
            (account) =>
              account.id === activeCodexAccountId &&
              isCodexSystemDefaultTwin(account, codexAccounts, null)
          ) && (
            <div
              data-account-actions-row=""
              className={`flex w-full items-start justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors ${
                systemCodexNeedsSignIn
                  ? 'border-destructive/50 bg-destructive/5'
                  : systemCodexActive
                    ? 'border-foreground/20 bg-accent/15'
                    : 'border-border/70 hover:border-border hover:bg-accent/8'
              }`}
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-medium">
                    {systemCodexIdentity?.email ||
                      translate('prompt.login.unknown', 'This Mac sign-in (email unknown)')}
                  </span>
                  {systemCodexActive ? (
                    <Badge
                      variant="outline"
                      className="h-4 shrink-0 rounded px-1.5 text-[10px] font-medium leading-none text-foreground/80"
                    >
                      {translate('prompt.login.inUse', 'In use')}
                    </Badge>
                  ) : null}
                  {systemCodexNeedsSignIn ? (
                    <Badge
                      variant="destructive"
                      className="h-4 shrink-0 rounded px-1.5 text-[10px] font-medium leading-none"
                    >
                      {translate(
                        'auto.components.settings.AccountsPane.93c47b333a',
                        'Needs sign-in'
                      )}
                    </Badge>
                  ) : null}
                </div>
                {systemCodexIdentity?.authKind === 'oauth' &&
                systemCodexIdentity.email &&
                !systemCodexNeedsSignIn ? null : (
                  <span
                    className={`truncate text-[11px] ${
                      systemCodexNeedsSignIn ? 'text-destructive' : 'text-muted-foreground'
                    }`}
                  >
                    {systemCodexNeedsSignIn
                      ? systemCodexMissingSignIn
                        ? translate(
                            'auto.components.settings.AccountsPane.codexSystemDefaultNeedsSignIn',
                            'No Codex sign-in was found for {{value0}}.',
                            { value0: accountRuntimeSentenceLabel }
                          )
                        : translate(
                            'auto.components.settings.AccountsPane.fd62f37c24',
                            'Codex reported this {{value0}} login is out of date.',
                            { value0: accountRuntimeSentenceLabel }
                          )
                      : getCodexSystemDefaultSubtitle(
                          systemCodexIdentity,
                          accountRuntimeSentenceLabel
                        )}
                  </span>
                )}
                {!isRemoteAccountScope && accountRuntime.runtime === 'host' ? (
                  <AccountRowUsage provider="codex" id={null} active={systemCodexActive} />
                ) : null}
              </div>
              {!systemCodexActive && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() =>
                    void runCodexAccountAction('select:system', () =>
                      selectCodexProviderAccount(accountOwner, {
                        accountId: null,
                        runtime: accountRuntime.runtime,
                        wslDistro: accountRuntime.wslDistro
                      })
                    )
                  }
                  disabled={codexAction !== 'idle' || accountRuntimeUnavailable}
                  className="h-6 shrink-0 px-2 text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeftRight className="size-3" />
                  {translate('prompt.login.switch', 'Use this account')}
                </Button>
              )}
            </div>
          )}
          {visibleCodexAccounts.map((account) => renderCodexAccountRow(account, model))}
        </div>
      </SearchableSetting>
      {!isRemoteAccountScope && accountRuntime.runtime === 'host' && (
        <OtherLogins
          codex={codexAccounts}
          onLogin={addLocalCodex}
          disabled={codexAction !== 'idle' || wslCapabilitiesLoading || accountRuntimeUnavailable}
        />
      )}
    </section>
  )
}
