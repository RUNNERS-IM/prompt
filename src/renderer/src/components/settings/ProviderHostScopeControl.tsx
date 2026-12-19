import { ServerCog } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/store'
import type { ProviderHostScope } from './provider-account-scope'
import { translate } from '@/i18n/i18n'
import { PROMPT_SIMPLE_SETTINGS } from '@/lib/prompt-hidden-settings'

type ProviderHostScopeControlProps = {
  labelPrefix: string
  scope: ProviderHostScope
  className?: string
}

export function ProviderHostScopeControl({
  labelPrefix,
  scope,
  className
}: ProviderHostScopeControlProps): React.JSX.Element | null {
  const openSettingsPage = useAppStore((state) => state.openSettingsPage)
  const openSettingsTarget = useAppStore((state) => state.openSettingsTarget)

  // Prompt 는 원격 서버 칸을 숨겨 늘 이 컴퓨터만 쓴다. 범위 설명과 「원격 서버 열기」 단추는
  // 고를 것이 없고 단추는 숨긴 칸으로 가므로 통째로 뺀다.
  if (PROMPT_SIMPLE_SETTINGS) {
    return null
  }

  const openHostsSettings = (): void => {
    openSettingsPage()
    openSettingsTarget({ pane: 'servers', repoId: null, sectionId: 'default-runtime' })
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* Wrap actions before narrow integration cards collapse the scope copy. */}
        <div className="min-w-[min(14rem,100%)] flex-1">
          <span className="font-medium text-foreground">
            {translate(
              'auto.components.settings.ProviderHostScopeControl.scope_label',
              '{{value0}}: {{value1}}',
              { value0: labelPrefix, value1: scope.label }
            )}
          </span>
          <div className="mt-0.5 text-muted-foreground">{scope.description}</div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0"
          onClick={openHostsSettings}
        >
          <ServerCog className="size-3.5" />
          {translate(
            'auto.components.settings.ProviderHostScopeControl.change_host',
            'Open Remote Servers'
          )}
        </Button>
      </div>
    </div>
  )
}
