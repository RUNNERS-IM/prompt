import { capturePromptMenus } from './prompt-menu-test-shots'
// 시험 촬영 모드(RUNNERS_TEST_SHOTS). 앱이 스스로 작업 창 · 설정 탭 · 계정 메뉴 · 정보 · 메뉴 막대 패널을
// 열어 언어 × 밝은 · 어두운으로 찍고 꺼진다. 공통 부분은 runners-app-kit/test-shots.ts 가 맡고,
// 여기에는 Prompt 의 화면을 여는 차례만 둔다(규약: ~/git/runners/_docs/[PROGRAM] 시험 촬영 규약.md).
// 켜고 끄는 것은 RUNNERS_TEST_SHOTS 하나로만 정한다(개발 전용 분기 뒤에 두지 않아 CI 운영 빌드에서도 찍힌다).
// 언어를 바꾸려고 설정의 uiLanguage 에 쓰므로, 끝나면 처음 값으로 되돌린 뒤 끈다. 시험은 시험용 사용자 자료 폴더로 돌린다.
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app, nativeTheme, type BrowserWindow } from 'electron'
import { mainProcessState as state } from './main-process-state'
import {
  keepHidden,
  prepareTestShots,
  readTestShots,
  runTestShots,
  type TestShotPass
} from '../runners-app-kit/test-shots'
import { showPromptMenuPanelForTestShots } from '../tray/prompt-menu-panel-window'
import { openPromptNoticesWindowForTestShots } from '../window/prompt-notices-window'
import { addPromptTestShotAccounts } from './prompt-test-shot-accounts'

const config = readTestShots()

const SHOT_WIDTH = 1280
const SHOT_HEIGHT = 800
/** 누른 뒤 화면이 다시 그려질 때까지 기다리는 시간. */
const SETTLE_MS = 1200
/** 메뉴 촬영용 예시 탭을 이미 열었는지. */
let sampleTabOpened = false

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** app.whenReady 앞에서 부른다. */
export function preparePromptTestShots(): void {
  prepareTestShots(config, app.commandLine)
}

/** 화면을 가리지 않게: 투명하게 한 뒤 앞으로 올리지 않고 보인다. 보이지 않은 창은 그려지지 않아 찍히지 않는다. */
function hideAndShow(window: BrowserWindow): void {
  keepHidden(window)
  window.show = () => window.showInactive()
  window.focus = () => {}
}

async function waitForMainWindow(): Promise<BrowserWindow> {
  for (;;) {
    const window = state.mainWindow
    if (window && !window.isDestroyed() && !window.webContents.isLoading()) {
      return window
    }
    await pause(250)
  }
}

async function waitForLoad(window: BrowserWindow): Promise<void> {
  if (window.webContents.isLoading()) {
    await new Promise<void>((resolve) =>
      window.webContents.once('did-finish-load', () => resolve())
    )
  }
}

/** 고르는 글과 맞는 n 번째 보이는 요소의 가운데 좌표. 없으면 null. */
async function centerOf(
  window: BrowserWindow,
  selector: string,
  text: string | null,
  index = 0
): Promise<{ x: number; y: number } | null> {
  return window.webContents.executeJavaScript(`(() => {
    const text = ${JSON.stringify(text)}
    const found = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0 && (text === null || el.textContent.includes(text))
    })[${index}]
    if (!found) return null
    const r = found.getBoundingClientRect()
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }
  })()`)
}

/** 시험 장면에서 넣은 새 판 카드가 창 안에 실제로 보이는지 확인한다. */
function isTestUpdateCardVisible(window: BrowserWindow): Promise<boolean> {
  return window.webContents.executeJavaScript(`(() => {
    const card = document.querySelector('[data-prompt-update-version="99.0.0"]')
    if (!card) return false
    const bounds = card.getBoundingClientRect()
    return bounds.width > 0 && bounds.height > 0 && bounds.bottom > 0 &&
      bounds.top < innerHeight && bounds.right > 0 && bounds.left < innerWidth &&
      getComputedStyle(card).visibility === 'visible' && getComputedStyle(card).opacity !== '0'
  })()`)
}

/** Radix 메뉴는 pointerdown 으로 열리므로 element.click() 대신 실제 마우스 입력을 보낸다. */
async function press(
  window: BrowserWindow,
  selector: string,
  text: string | null = null,
  index = 0
): Promise<boolean> {
  const point = await centerOf(window, selector, text, index)
  if (!point) {
    return false
  }
  const base = { x: point.x, y: point.y, button: 'left' as const, clickCount: 1 }
  window.webContents.sendInputEvent({ type: 'mouseMove', x: point.x, y: point.y })
  window.webContents.sendInputEvent({ type: 'mouseDown', ...base })
  window.webContents.sendInputEvent({ type: 'mouseUp', ...base })
  await pause(SETTLE_MS)
  return true
}

async function escape(window: BrowserWindow): Promise<void> {
  window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
  window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' })
  await pause(500)
}

/** 화면 쪽 촬영 장면(lib/prompt-test-shot-scenes.ts)을 부르고 그려질 때까지 기다린다. */
async function scene(window: BrowserWindow, name: string): Promise<void> {
  await window.webContents.executeJavaScript(`window.__promptTestShotScenes?.${name}()`)
  await pause(SETTLE_MS)
}

const SETTINGS_NAV = '[data-prompt-settings-sidebar] button'

async function settingsLabels(window: BrowserWindow): Promise<string[]> {
  return window.webContents.executeJavaScript(`(() =>
    [...document.querySelectorAll(${JSON.stringify(SETTINGS_NAV)})]
      .slice(1)
      .map((el) => el.textContent.trim())
      .filter(Boolean)
  )()`)
}

async function closeSettings(window: BrowserWindow): Promise<void> {
  // 첫 단추가 「앱으로 돌아가기」다.
  await press(window, SETTINGS_NAV)
}

async function promptScenes(window: BrowserWindow, pass: TestShotPass): Promise<void> {
  await scene(window, 'clearUpdate')
  await pass.shot(window, 'main', '작업 창')

  if (pass.wants('popups')) {
    await scene(window, 'updateAvailable')
    if (await isTestUpdateCardVisible(window)) {
      await pass.shot(window, 'popups', '새-판-알림')
    } else {
      pass.fail('popups', '새-판-알림', '시험용 새 판 알림 카드가 보이지 않음')
    }
    await scene(window, 'clearUpdate')
  }

  // 계정: 사이드바의 Claude 계정 고르기 메뉴. 글이 언어마다 달라 단추 표시로 찾는다.
  if (await press(window, '[data-prompt-claude-account-trigger]')) {
    // 메뉴를 열면 사용량을 다시 받아온다. 그 실패가 끝난 뒤에 지어낸 숫자를 넣는다.
    await scene(window, 'accountUsage')
    await pass.shot(window, 'account', '계정 고르기')
    await escape(window)
  } else {
    pass.note('사이드바 계정 고르기 단추를 찾지 못함')
  }
  // 계정을 바꾼 뒤 뜨는 창(세션 목록 포함)과 다시 켜는 중 알림. 지어낸 세션으로 연다.
  await scene(window, 'accountSwitch')
  await pass.shot(window, 'account', '계정 바꾸기 창')
  await scene(window, 'scrollSwitchList')
  await pass.shot(window, 'account', '계정 바꾸기 창 아래')
  await scene(window, 'clear')
  await scene(window, 'restartToast')
  await pass.shot(window, 'account', '다시 켜는 중 알림')
  await scene(window, 'clear')

  if (pass.wants('menu')) {
    // 메뉴가 어느 탭 것인지 보이게 예시 폴더로 탭 하나를 먼저 연다. 폴더 이름만 화면에 나온다.
    // 언어 · 밝기마다 다시 불리지만 탭은 처음 한 번만 연다. 연 탭은 앱이 기억해 다음 차례에도 남는다.
    if (!sampleTabOpened) {
      // 촬영마다 새 폴더를 쓴다. 꺼도 남는 터미널 관리 프로세스가 같은 폴더의 지난 탭을 되살리지 않게.
      const sample = join(tmpdir(), `prompt-test-shots-${Date.now()}`, 'sample-web')
      mkdirSync(sample, { recursive: true })
      sampleTabOpened = await window.webContents.executeJavaScript(
        `window.__promptTestShotScenes?.openSampleTab(${JSON.stringify(sample)})`
      )
      if (!sampleTabOpened) {
        pass.note('메뉴 촬영 전 예시 탭을 열지 못함')
      }
      await pause(SETTLE_MS * 2)
    }
    await capturePromptMenus(window, pass, SETTLE_MS)
    await closeSettings(window)
  }

  // 설정: 사이드바에 보이는 탭 전부. 이름은 그 언어로 보이는 글 그대로 쓴다.
  window.webContents.send('ui:openSettings')
  await pause(SETTLE_MS * 2)
  const labels = pass.wants('settings') ? await settingsLabels(window) : []
  if (pass.wants('settings') && labels.length === 0) {
    pass.note('설정 탭을 찾지 못함')
  }
  for (const [index, label] of labels.entries()) {
    await press(window, SETTINGS_NAV, null, index + 1)
    if (label === '계정' || label === 'Account') {
      await scene(window, 'accountUsage')
      await pause(SETTLE_MS)
    }
    await pass.shot(window, 'settings', label)
    if (pass.wants('settings') && label === 'Claude') {
      if (
        await press(
          window,
          'button[aria-label="에이전트 설정 펼치기"],button[aria-label="Expand agent settings"]'
        )
      ) {
        await pause(SETTLE_MS)
        await pass.shot(window, 'settings', `${label}-실행`)
      }
    }
    if (pass.wants('settings')) {
      const pages = await window.webContents.executeJavaScript(`(()=>{
      const panel=document.querySelector('[data-prompt-settings-panel]')
      const scroll=[panel,...(panel?.querySelectorAll('*')??[])].find(el=>el && el.scrollHeight>el.clientHeight+3 && el.clientHeight>240 && ['auto','scroll'].includes(getComputedStyle(el).overflowY))
      if(!scroll)return 0
      scroll.scrollTop=0
      scroll.dataset.promptShotScroll='yes'
      return Math.ceil((scroll.scrollHeight-scroll.clientHeight)/(scroll.clientHeight-65))
    })()`)
      for (let n = 1; n <= pages; n++) {
        await window.webContents.executeJavaScript(
          `(()=>{const el=document.querySelector('[data-prompt-shot-scroll]'); if(el)el.scrollTop=(el.clientHeight-65)*${n}})()`
        )
        await pause(SETTLE_MS)
        await pass.shot(window, 'settings', `${label}-아래-${n}`)
      }
      await window.webContents.executeJavaScript(
        "document.querySelectorAll('[data-prompt-shot-scroll]').forEach(el=>{el.scrollTop=0;delete el.dataset.promptShotScroll})"
      )
    }
    if (
      pass.wants('settings') &&
      (await window.webContents.executeJavaScript(
        "!!document.getElementById('accounts-codex') && !!document.getElementById('accounts-claude')"
      ))
    ) {
      await scene(window, 'accountUsage')
      await window.webContents.executeJavaScript(
        "document.getElementById('accounts-codex')?.scrollIntoView({block: 'end', behavior: 'instant'})"
      )
      await pause(SETTLE_MS)
      await pass.shot(window, 'settings', `${label}-Claude-Codex`)
    }
  }
  await closeSettings(window)

  // 창: 정보(설정의 정보 칸)와 오픈 소스 고지 창
  window.webContents.send('ui:openAboutSettings')
  await pause(SETTLE_MS * 2)
  await pass.shot(window, 'popups', '정보')
  await closeSettings(window)
  if (pass.wants('popups')) {
    const notices = openPromptNoticesWindowForTestShots(state.store, hideAndShow)
    await waitForLoad(notices)
    await pause(SETTLE_MS * 2)
    await pass.shot(notices, 'popups', '오픈-소스-고지')
    notices.destroy()
  } else {
    await pass.shot(window, 'popups', '오픈-소스-고지')
  }

  // 메뉴 막대 패널(맥만)
  const panel = pass.wants('menu') ? showPromptMenuPanelForTestShots(hideAndShow) : null
  if (panel) {
    await waitForLoad(panel)
    // 패널 바탕은 OS 가 그리는 흐림이라 capturePage 에 안 찍힌다. 사진에서 글이 보이게 불투명한 바탕을 깐다.
    panel.setVibrancy(null)
    panel.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#2a2a2a' : '#f2f2f2')
    await pause(SETTLE_MS)
    await pass.shot(panel, 'menu', '메뉴-막대-패널')
    panel.hide()
  } else {
    await pass.shot(window, 'menu', '메뉴-막대-패널')
    if (pass.wants('menu')) {
      pass.note('메뉴 막대 패널 없음(맥이 아님)')
    }
  }
}

/** 시작이 끝난 뒤 부른다. 시험 촬영 모드가 아니면 아무것도 안 한다. */
export async function startPromptTestShots(): Promise<void> {
  if (!config) {
    return
  }
  const window = await waitForMainWindow()
  hideAndShow(window)
  window.showInactive()
  window.setContentSize(SHOT_WIDTH, SHOT_HEIGHT)
  // 첫 화면이 다 그려질 때까지
  await pause(SETTLE_MS * 4)
  if (config.account) {
    config.warnings.push(`RUNNERS_TEST_ACCOUNT=${config.account} 는 Prompt 에서 아직 쓰지 않음`)
  }
  const restoreAccounts = addPromptTestShotAccounts()
  const firstLanguage: unknown = await window.webContents.executeJavaScript(
    'window.api.settings.get().then((settings) => settings?.uiLanguage ?? null)'
  )
  await runTestShots({
    config,
    app: {
      getVersion: () => app.getVersion(),
      quit: () => {
        // 끄기 확인 창 등으로 멈추지 않게
        setTimeout(() => app.exit(0), 10_000).unref()
        restoreAccounts()
        void window.webContents
          .executeJavaScript(
            `window.api.settings.set({ uiLanguage: ${JSON.stringify(firstLanguage ?? 'system')} })`
          )
          .catch(() => {})
          .finally(() => app.quit())
      }
    },
    nativeTheme,
    settleMs: SETTLE_MS,
    async setLanguage(lang) {
      await window.webContents.executeJavaScript(
        `window.api.settings.set({ uiLanguage: ${JSON.stringify(lang)} })`
      )
      const loaded = new Promise<void>((resolve) =>
        window.webContents.once('did-finish-load', () => resolve())
      )
      window.webContents.reload()
      await loaded
      await pause(SETTLE_MS * 4)
    },
    scenes: (pass) => promptScenes(window, pass)
  })
}
