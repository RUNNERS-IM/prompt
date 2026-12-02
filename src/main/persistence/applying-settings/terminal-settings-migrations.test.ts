import { describe, expect, it } from 'vitest'
import { isKoreanUiLanguage } from '../../i18n/korean-ui-language'
import {
  migrateAgentYoloDefaults,
  migrateKoreanTerminalFontDefault
} from './terminal-settings-migrations'

describe('migrateAgentYoloDefaults', () => {
  it('keeps newly added agent defaults manual for already migrated profiles', () => {
    const migrated = migrateAgentYoloDefaults({
      agentYoloDefaultsMigrated: true,
      agentDefaultArgs: { claude: '--dangerously-skip-permissions' },
      agentDefaultEnv: {}
    } as never)

    expect(migrated.agentDefaultArgs?.droid).toBe('')
    expect(migrated.agentDefaultEnv?.goose).toEqual({})
  })

  it('updates the previous Devin default for existing profiles', () => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: This test only supplies the settings fields consumed by this migration.
    const migrated = migrateAgentYoloDefaults({
      agentYoloDefaultsMigrated: true,
      agentDefaultArgs: { devin: '--permission-mode bypass' },
      agentDefaultEnv: {}
    } as never)

    expect(migrated.agentDefaultArgs?.devin).toBe(
      '--permission-mode bypass --respect-workspace-trust false'
    )
  })
})

describe('migrateKoreanTerminalFontDefault', () => {
  it('leaves the stored font and migration marker unset when the system language is unknown', () => {
    const settings = { terminalFontFamily: 'SF Mono', terminalFontSize: 14 }
    expect(migrateKoreanTerminalFontDefault(settings, isKoreanUiLanguage('system'))).toEqual({
      settings: {},
      needsSave: false
    })
  })

  it('migrates explicit Korean preferences on a headless host', () => {
    expect(migrateKoreanTerminalFontDefault({}, isKoreanUiLanguage('ko'))).toEqual({
      settings: {
        terminalFontFamily: 'D2Coding',
        terminalFontSize: 15,
        terminalFontKoreanDefaultApplied: true
      },
      needsSave: true
    })
  })

  it('uses the injected desktop system language', () => {
    const koreanUi = isKoreanUiLanguage('system', () => ({
      status: 'supported',
      detectedTag: 'ko-KR',
      locale: 'ko',
      source: 'native'
    }))
    expect(migrateKoreanTerminalFontDefault({}, koreanUi).settings.terminalFontFamily).toBe(
      'D2Coding'
    )
  })
  it('moves a Korean profile on the old SF Mono default to D2Coding at 15', () => {
    expect(
      migrateKoreanTerminalFontDefault({ terminalFontFamily: 'SF Mono', terminalFontSize: 14 }, true)
    ).toEqual({
      settings: {
        terminalFontFamily: 'D2Coding',
        terminalFontSize: 15,
        terminalFontKoreanDefaultApplied: true
      },
      needsSave: true
    })
  })

  it('keeps a size the user changed while moving the font', () => {
    expect(
      migrateKoreanTerminalFontDefault({ terminalFontFamily: 'SF Mono', terminalFontSize: 18 }, true)
        .settings
    ).toEqual({ terminalFontFamily: 'D2Coding', terminalFontKoreanDefaultApplied: true })
  })

  it('keeps a font the user picked and only stamps the guard', () => {
    expect(
      migrateKoreanTerminalFontDefault({ terminalFontFamily: 'JetBrains Mono' }, true)
    ).toEqual({ settings: { terminalFontKoreanDefaultApplied: true }, needsSave: true })
  })

  it('leaves non-Korean profiles on their font', () => {
    expect(migrateKoreanTerminalFontDefault({ terminalFontFamily: 'SF Mono' }, false)).toEqual({
      settings: { terminalFontKoreanDefaultApplied: true },
      needsSave: true
    })
  })

  it('runs only once, so a later switch back to SF Mono stays', () => {
    expect(
      migrateKoreanTerminalFontDefault(
        { terminalFontFamily: 'SF Mono', terminalFontKoreanDefaultApplied: true },
        true
      )
    ).toEqual({ settings: { terminalFontKoreanDefaultApplied: true }, needsSave: false })
  })
})
