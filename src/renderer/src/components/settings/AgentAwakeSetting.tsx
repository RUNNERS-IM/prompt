import type { GlobalSettings } from '../../../../shared/global-settings-types'
import { Label } from '../ui/label'
import { PROMPT_SIMPLE_SETTINGS } from '@/lib/prompt-hidden-settings'
import {
  getAgentAwakeDescription,
  getAgentAwakeModeLabel,
  getAgentAwakeSearchKeywords,
  getAgentAwakeTitle
} from './agent-awake-copy'
import { SearchableSetting } from './SearchableSetting'
import { SettingsSegmentedControl } from './SettingsFormControls'
import {
  computerAwakeSettingsForMode,
  normalizeComputerAwakeMode,
  type ComputerAwakeMode
} from '../../../../shared/computer-awake-mode'

type AgentAwakeSettingProps = {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}

export function AgentAwakeSetting({
  settings,
  updateSettings
}: AgentAwakeSettingProps): React.JSX.Element {
  const title = getAgentAwakeTitle()
  const description = getAgentAwakeDescription()
  const mode = normalizeComputerAwakeMode(
    settings.computerAwakeMode,
    settings.keepComputerAwakeWhileAgentsRun
  )
  const setMode = (nextMode: ComputerAwakeMode): void => {
    updateSettings(computerAwakeSettingsForMode(nextMode))
  }

  return (
    <section className="space-y-3">
      <SearchableSetting
        title={title}
        description={description}
        keywords={getAgentAwakeSearchKeywords()}
      >
        {/* Prompt: 설명 줄은 빼고 이름과 고르기 칸을 한 줄 가운데에 맞춘다. 빈 설명 칸 때문에
            이름만 위로 붙고 줄이 높아 보였다(2027-01-01 「컴팩하게 · 깔끔하게」). */}
        <div
          className={`flex justify-between gap-4 ${PROMPT_SIMPLE_SETTINGS ? 'items-center py-[13px]' : 'items-start py-2'}`}
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <Label className="text-[13px] leading-4">{title}</Label>
            {PROMPT_SIMPLE_SETTINGS ? null : (
              <p className="text-2xs leading-[14px] text-muted-foreground">{description}</p>
            )}
          </div>
          <SettingsSegmentedControl
            value={mode}
            onChange={setMode}
            ariaLabel={title}
            size="sm"
            options={[
              {
                value: 'on',
                label: getAgentAwakeModeLabel('on')
              },
              {
                value: 'auto',
                label: getAgentAwakeModeLabel('auto')
              },
              {
                value: 'off',
                label: getAgentAwakeModeLabel('off')
              }
            ]}
          />
        </div>
      </SearchableSetting>
    </section>
  )
}
