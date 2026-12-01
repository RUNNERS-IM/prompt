import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { runTestShots } from './test-shots'

it('records the missing screen without a screenshot and continues to the next theme', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'prompt-test-shots-'))
  const writeFile = vi.fn()
  const quit = vi.fn()
  try {
    await runTestShots({
      config: { dir, langs: ['ko'], scopes: ['popups'], account: null, warnings: [] },
      app: { getVersion: () => '1.0.0', quit },
      nativeTheme: { themeSource: 'system' },
      settleMs: 0,
      writeFile,
      scenes: async (pass) => {
        pass.fail('popups', '새-판-알림', '시험용 새 판 알림 카드가 보이지 않음')
        pass.fail('main', '작업 창', '촬영 범위 밖')
      }
    })
    expect(writeFile).toHaveBeenCalledTimes(1)
    expect(writeFile.mock.calls[0][0]).toBe(join(dir, 'shots.json'))
    const result = JSON.parse(writeFile.mock.calls[0][1])
    expect(result.error).toBeNull()
    expect(result.shots).toEqual([])
    expect(result.failures).toEqual(
      ['light', 'dark'].map((theme) => ({
        scope: 'popups',
        screen: '새-판-알림',
        lang: 'ko',
        theme,
        version: '1.0.0',
        reason: '시험용 새 판 알림 카드가 보이지 않음'
      }))
    )
    expect(quit).toHaveBeenCalledOnce()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
