import { isActiveSystemDefaultTwin } from '@/lib/claude-account-label'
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
import { OtherLogins } from './claude-accounts-on-other-computers'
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
          {!visibleClaudeAccounts.some(
            (account) =>
              account.id === claudeAccounts.activeAccountId &&
              isActiveSystemDefaultTwin(account, claudeAccounts, null)
          ) && (
            <div
              data-account-actions-row=""
              className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors ${
                systemClaudeActive
                  ? 'border-foreground/20 bg-accent/15'
                  : 'border-border/70 hover:border-border hover:bg-accent/8'
              }`}
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-medium">
                    {systemDefaultEmail ||
                      translate('prompt.login.unknown', 'This Mac sign-in (email unknown)')}
                  </span>
                  {systemClaudeActive ? (
                    <Badge
                      variant="outline"
                      className="h-4 shrink-0 rounded px-1.5 text-[10px] font-medium leading-none text-foreground/80"
                    >
                      {translate('prompt.login.inUse', 'In use')}
                    </Badge>
                  ) : null}
                </div>
                {!isRemoteAccountScope && accountRuntime.runtime === 'host' ? (
                  <AccountRowUsage provider="claude" id={null} active={systemClaudeActive} />
                ) : null}
              </div>
              {!systemClaudeActive && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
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
                  className="h-6 shrink-0 px-2 text-muted-foreground hover:text-foreground"
                >
                  {translate('prompt.login.switch', 'Use this account')}
                </Button>
              )}
            </div>
          )}
          {systemDefaultIsSaved ? (
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {translate(
                  'prompt.login.copied',
                  'This Mac also uses {{value0}}. If this is not your login, run claude /login.',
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
          {visibleClaudeAccounts.map((account) => {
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
                data-account-actions-row=""
                key={account.id}
                className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors ${
                  isActive
                    ? 'border-foreground/20 bg-accent/15'
                    : 'border-border/70 hover:border-border hover:bg-accent/8'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-3 max-md:flex-col max-md:items-start">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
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
                            {translate('prompt.login.inUse', 'In use')}
                          </Badge>
                        ) : null}
                        <ClaudeAccountPausedBadge accountId={account.id} />
                      </div>
                      <span className="text-[11px] break-words text-muted-foreground">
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
                  </div>
                  <div className="flex shrink-0 items-center justify-end gap-1 max-md:w-full max-md:flex-wrap">
                    {!isActive && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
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
                        className="h-6 shrink-0 px-2 text-muted-foreground hover:text-foreground"
                      >
                        {translate('prompt.login.switch', 'Use this account')}
                      </Button>
                    )}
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
          })}
        </div>
      </SearchableSetting>
      {isRemoteAccountScope || accountRuntime.runtime !== 'host' ? null : (
        <OtherLogins
          here={claudeAccounts}
          onLogin={() => addClaudeAccount(false)}
          disabled={addDisabled}
        />
      )}
      {isRemoteAccountScope ? null : (
        <ClaudeRunningSessionSwitchSetting settings={settings} updateSettings={updateSettings} />
      )}
    </section>
  )
}
