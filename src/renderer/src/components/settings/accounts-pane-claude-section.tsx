import { AccountRowUsage } from './account-row-usage'
/* eslint-disable max-lines -- 이미 400줄을 넘은 계정 칸 그리기 파일. 나누기는 따로 한다. */
import { Loader2, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { selectClaudeProviderAccount } from '@/runtime/runtime-provider-accounts-client'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { ButtonGroup } from '../ui/button-group'
import { Label } from '../ui/label'
import { ClaudeIcon } from '../status-bar/icons'
import { PROMPT_SIMPLE_SETTINGS } from '@/lib/prompt-hidden-settings'
import { SearchableSetting } from './SearchableSetting'
import { ClaudeRunningSessionSwitchSetting } from './claude-running-session-switch-setting'
import { ClaudeAccountsOnOtherComputers } from './claude-accounts-on-other-computers'
import {
  getProviderAccountRuntime,
  providerAccountIsActiveInView
} from './provider-account-visibility'
import { formatAccountTimestamp, getClaudeAccountRuntimeLabel } from './accounts-pane-runtime'
import type { AccountsPaneSectionModel } from './accounts-pane-types'
import {
  canOfferClaudeSignInLink,
  ClaudeSignInLinkMenu,
  withCopiedClaudeLink
} from './claude-sign-in-link-menu'
import {
  ClaudeAccountPauseButton,
  ClaudeAccountPausedBadge,
  ClaudeAccountPausedDim,
  ClaudeAccountPlan
} from './claude-account-row-pause-plan'
import { addClaudeAccountOnHost } from '@/runtime/runtime-host-account-sign-in-client'
import { HostAccountSignInPrompt } from './HostAccountSignInPrompt'
import {
  accountAdditionShownInPrompt,
  cancelAccountAddition,
  trackAccountAddition
} from './account-add-cancel-target'

export function renderClaudeAccountsSection(model: AccountsPaneSectionModel): React.JSX.Element {
  const {
    accountRuntime,
    accountRuntimeSentenceLabel,
    accountRuntimeUnavailable,
    accountVisibilityOptions,
    claudeAccounts,
    claudeAction,
    isRemoteAccountScope,
    remoteAccountScopeNotice,
    runClaudeAccountAction,
    setRemoveClaudeTarget,
    settings,
    accountOwner,
    systemClaudeActive,
    updateSettings,
    visibleClaudeAccounts,
    wslCapabilitiesLoading
  } = model
  // System default belongs to the host home, never a WSL distro.
  const systemDefaultEmail =
    accountRuntime.runtime === 'host' ? claudeAccounts.systemDefaultEmail : undefined
  // Warn only with copy evidence; saving one’s own login as an account is normal.
  const systemDefaultIsSaved =
    !!systemDefaultEmail &&
    claudeAccounts.systemDefaultMayBeCopied === true &&
    !settings.claudeCopiedSystemDefaultNoticeDismissed &&
    claudeAccounts.accounts.some(
      (account) => account.email.toLowerCase() === systemDefaultEmail.toLowerCase()
    )
  const addDisabled = claudeAction !== 'idle' || wslCapabilitiesLoading || accountRuntimeUnavailable
  // Remote additions must run login on the account owner rather than this device.
  const addClaudeAccount = (copyLink: boolean): Promise<void> =>
    runClaudeAccountAction('adding', () =>
      trackAccountAddition('claude', accountOwner, () =>
        accountOwner.kind === 'environment'
          ? addClaudeAccountOnHost(accountOwner)
          : withCopiedClaudeLink(
              copyLink,
              window.api.claudeAccounts.add({
                runtime: accountRuntime.runtime,
                wslDistro: accountRuntime.wslDistro,
                copyLink
              })
            )
      )
    )
  return (
    <section key="claude-accounts" id="accounts-claude" className="space-y-4 scroll-mt-6">
      <div className="space-y-1" data-prompt-group-title="">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          {PROMPT_SIMPLE_SETTINGS ? (
            translate('auto.components.settings.AccountsPane.8bbfd74556', 'Claude accounts')
          ) : (
            <>
              <ClaudeIcon size={16} />
              {translate('auto.components.settings.AccountsPane.26ef4b55be', 'Claude')}
            </>
          )}
        </h3>
        <p className="text-xs text-muted-foreground">
          {PROMPT_SIMPLE_SETTINGS
            ? translate(
                'prompt.settings.account.claudeDescription',
                'Use your system Claude login or add Claude accounts to switch between them on this Mac.'
              )
            : translate(
                'auto.components.settings.AccountsPane.72b36ea174',
                'Optional. Orca can use your normal Claude login; add accounts only if you want quick switching without moving chat sessions.'
              )}
        </p>
      </div>

      <SearchableSetting
        title={translate('auto.components.settings.AccountsPane.8bbfd74556', 'Claude accounts')}
        description={translate(
          'accounts.claude.profileSwitching',
          'Switching applies to the next Claude you start in any tab.'
        )}
        keywords={[
          translate(
            'prompt.settings.account.keywords',
            'login sign in email account usage limit plan'
          ),
          'claude',
          'account',
          'rate limit',
          'status bar',
          'quota'
        ]}
        className="space-y-3 py-2"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <Label className="text-[13px] leading-4">
              {translate('auto.components.settings.AccountsPane.94d351af4a', 'Accounts')}
            </Label>
            <p className="text-2xs leading-[14px] text-muted-foreground">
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
            <ButtonGroup>
              <Button
                variant="outline"
                size="xs"
                onClick={() => void addClaudeAccount(false)}
                disabled={addDisabled}
                className="gap-1.5"
              >
                {claudeAction === 'adding' ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Plus className="size-3" />
                )}
                {PROMPT_SIMPLE_SETTINGS
                  ? translate('prompt.settings.account.addClaude', 'Add Claude account')
                  : translate('auto.components.settings.AccountsPane.b0e948a4f9', 'Add Account')}
              </Button>
              {!isRemoteAccountScope && canOfferClaudeSignInLink(accountRuntime.runtime) ? (
                <ClaudeSignInLinkMenu
                  variant="outline"
                  disabled={addDisabled}
                  onCopyLink={() => void addClaudeAccount(true)}
                />
              ) : null}
            </ButtonGroup>
            {/* Follow the running addition; hide Cancel only when its server prompt already offers it. */}
            {claudeAction === 'adding' && !accountAdditionShownInPrompt('claude', accountOwner) ? (
              <Button
                variant="ghost"
                size="xs"
                onClick={() =>
                  void cancelAccountAddition('claude', () =>
                    window.api.claudeAccounts.cancelPendingLogin()
                  )
                }
                className="gap-1.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
                {translate('auto.components.settings.AccountsPane.dbb9626ed1', 'Cancel')}
              </Button>
            ) : null}
          </div>
        </div>
        {remoteAccountScopeNotice}
        {isRemoteAccountScope ? (
          <HostAccountSignInPrompt
            owner={accountOwner}
            provider="claude"
            hostLabel={accountRuntimeSentenceLabel}
          />
        ) : null}

        <div className="space-y-2">
          <button
            type="button"
            onClick={() =>
              void runClaudeAccountAction('select:system', () =>
                selectClaudeProviderAccount(accountOwner, {
                  accountId: null,
                  runtime: accountRuntime.runtime,
                  wslDistro: accountRuntime.wslDistro
                })
              )
            }
            disabled={claudeAction !== 'idle' || accountRuntimeUnavailable}
            className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors ${
              systemClaudeActive
                ? 'border-foreground/20 bg-accent/15'
                : 'border-border/70 hover:border-border hover:bg-accent/8'
            } disabled:cursor-default disabled:opacity-100`}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-medium">
                  {systemDefaultEmail
                    ? translate(
                        'accounts.claude.systemDefaultNamed',
                        'System default: {{value0}}',
                        {
                          value0: systemDefaultEmail
                        }
                      )
                    : translate(
                        'auto.components.settings.AccountsPane.f2a265f8c7',
                        'System default'
                      )}
                </span>
                {systemClaudeActive ? (
                  <Badge
                    variant="outline"
                    className="h-4 shrink-0 rounded px-1.5 text-[10px] font-medium leading-none text-foreground/80"
                  >
                    {translate('auto.components.settings.AccountsPane.e74831fb6b', 'Active')}
                  </Badge>
                ) : null}
              </div>
              {PROMPT_SIMPLE_SETTINGS ? null : (
                <span className="truncate text-[11px] text-muted-foreground">
                  {translate(
                    'auto.components.settings.AccountsPane.e05d0ff737',
                    'Use your current {{value0}} Claude login.',
                    { value0: accountRuntimeSentenceLabel }
                  )}
                </span>
              )}
              {!isRemoteAccountScope && accountRuntime.runtime === 'host' && systemClaudeActive ? (
                <AccountRowUsage provider="claude" id={null} active />
              ) : null}
            </div>
          </button>
          {systemDefaultIsSaved ? (
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {translate(
                  'accounts.claude.systemDefaultIsSaved',
                  'System default is signed in as {{value0}}, which is also a saved account. An earlier Orca version may have copied that login there. If it is not your own login, select System default and run claude /login.',
                  { value0: systemDefaultEmail }
                )}
              </p>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => updateSettings({ claudeCopiedSystemDefaultNoticeDismissed: true })}
              >
                {translate('accounts.claude.systemDefaultIsSavedDismiss', 'Dismiss')}
              </Button>
            </div>
          ) : null}
          {visibleClaudeAccounts.length === 0 ? (
            <div className="rounded-md border border-dashed border-border/70 px-3 py-4 text-xs text-muted-foreground">
              {isRemoteAccountScope
                ? translate(
                    'auto.components.settings.AccountsPane.remoteEmptyClaudeAccounts',
                    'No managed Claude accounts on {{value0}}. It uses its system default Claude login; add accounts on that server.',
                    { value0: accountRuntimeSentenceLabel }
                  )
                : translate(
                    'auto.components.settings.AccountsPane.3fe7862418',
                    "No managed Claude accounts for {{value0}}. Orca will use that environment's system default Claude login until you add one here.",
                    { value0: accountRuntimeSentenceLabel }
                  )}
            </div>
          ) : (
            visibleClaudeAccounts.map((account) => {
              if (account.duplicateOf) {
                const forget =
                  accountOwner.kind === 'local'
                    ? window.api.claudeAccounts.forgetDuplicate
                    : undefined
                return (
                  <div
                    key={account.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{account.email}</div>
                      <div className="text-xs text-muted-foreground">
                        {translate(
                          'prompt.claudeAccount.duplicate',
                          'This account is already listed'
                        )}
                      </div>
                    </div>
                    {forget && (
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={claudeAction !== 'idle'}
                        onClick={() =>
                          void runClaudeAccountAction(`remove:${account.id}`, () =>
                            forget({ accountId: account.id })
                          )
                        }
                      >
                        {translate('prompt.claudeAccount.forgetDuplicate', 'Remove from list')}
                      </Button>
                    )}
                  </div>
                )
              }
              const isActive = providerAccountIsActiveInView(
                account,
                claudeAccounts,
                accountRuntime,
                accountVisibilityOptions
              )
              const isReauthing = claudeAction === `reauth:${account.id}`
              const isBusy = claudeAction !== 'idle' || accountRuntimeUnavailable
              const accountRuntimeView = getProviderAccountRuntime(account)
              const reauthenticate = (copyLink: boolean): Promise<void> =>
                runClaudeAccountAction(
                  `reauth:${account.id}`,
                  () =>
                    withCopiedClaudeLink(
                      copyLink,
                      window.api.claudeAccounts.reauthenticate({ accountId: account.id, copyLink })
                    ),
                  accountRuntimeView
                )

              return (
                <div
                  key={account.id}
                  className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors ${
                    isActive
                      ? 'border-foreground/20 bg-accent/15'
                      : 'border-border/70 hover:border-border hover:bg-accent/8'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-3 max-md:flex-col max-md:items-start">
                    <button
                      type="button"
                      onClick={() => {
                        void runClaudeAccountAction(
                          `select:${account.id}`,
                          () =>
                            selectClaudeProviderAccount(accountOwner, {
                              accountId: account.id,
                              ...accountRuntimeView
                            }),
                          accountRuntimeView
                        )
                      }}
                      disabled={isBusy || account.needsSignIn}
                      className="flex min-w-0 flex-1 flex-col gap-0.5 text-left disabled:cursor-default"
                    >
                      <ClaudeAccountPausedDim accountId={account.id}>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-medium">{account.email}</span>
                          {getProviderAccountRuntime(account).runtime === 'wsl' ? (
                            <Badge
                              variant="outline"
                              className="h-4 shrink-0 rounded px-1.5 text-[10px] font-medium leading-none text-foreground/70"
                            >
                              {getClaudeAccountRuntimeLabel(account, accountRuntime.label)}
                            </Badge>
                          ) : null}
                          {isActive ? (
                            <Badge
                              variant="outline"
                              className="h-4 shrink-0 rounded px-1.5 text-[10px] font-medium leading-none text-foreground/80"
                            >
                              {translate(
                                'auto.components.settings.AccountsPane.e74831fb6b',
                                'Active'
                              )}
                            </Badge>
                          ) : null}
                          <ClaudeAccountPausedBadge accountId={account.id} />
                        </div>
                        <span className="truncate text-[11px] text-muted-foreground">
                          {account.needsSignIn ? (
                            translate(
                              'accounts.claude.signInRequired',
                              'Sign in again to use this account'
                            )
                          ) : (
                            <>
                              {account.organizationName ? `${account.organizationName} · ` : null}
                              <ClaudeAccountPlan accountId={account.id} accounts={claudeAccounts} />
                              {formatAccountTimestamp(account.lastAuthenticatedAt)}
                            </>
                          )}
                        </span>
                      </ClaudeAccountPausedDim>
                      {!isRemoteAccountScope &&
                      getProviderAccountRuntime(account).runtime === 'host' ? (
                        <AccountRowUsage provider="claude" id={account.id} active={isActive} />
                      ) : null}
                    </button>
                    <div className="flex shrink-0 items-center justify-end gap-1 max-md:w-full max-md:flex-wrap">
                      {isRemoteAccountScope || accountRuntimeView.runtime !== 'host' ? null : (
                        <ClaudeAccountPauseButton accountId={account.id} disabled={isBusy} />
                      )}
                      <ButtonGroup>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={(event) => {
                            event.stopPropagation()
                            void reauthenticate(false)
                          }}
                          disabled={isRemoteAccountScope || isBusy}
                          className="h-6 px-2 text-muted-foreground hover:text-foreground"
                        >
                          {isReauthing ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <RefreshCw className="size-3" />
                          )}
                          {translate('accounts.claude.signInAgain', 'Sign in again')}
                        </Button>
                        {canOfferClaudeSignInLink(accountRuntimeView.runtime) ? (
                          <ClaudeSignInLinkMenu
                            variant="ghost"
                            disabled={isRemoteAccountScope || isBusy}
                            onCopyLink={() => void reauthenticate(true)}
                          />
                        ) : null}
                      </ButtonGroup>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={(event) => {
                          event.stopPropagation()
                          setRemoveClaudeTarget({
                            id: account.id,
                            runtime: getProviderAccountRuntime(account)
                          })
                        }}
                        disabled={isBusy}
                        className="h-6 px-2 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3" />
                        {translate('auto.components.settings.AccountsPane.db209ee572', 'Remove')}
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </SearchableSetting>
      {isRemoteAccountScope || accountRuntime.runtime !== 'host' ? null : (
        <ClaudeAccountsOnOtherComputers here={claudeAccounts} />
      )}
      {isRemoteAccountScope ? null : (
        <ClaudeRunningSessionSwitchSetting settings={settings} updateSettings={updateSettings} />
      )}
    </section>
  )
}
