import type { BrowserWindow } from 'electron'
import type { TestShotPass } from '../runners-app-kit/test-shots'

export async function capturePromptMenus(
  window: BrowserWindow,
  pass: TestShotPass,
  settleMs: number
): Promise<void> {
  const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
  const openScene = (kind: string): Promise<void> =>
    window.webContents.executeJavaScript(`window.__promptTestShotScenes.menus('${kind}')`)
  const menuScenes = new Map([
    ['tab', '탭'],
    ['terminal', '터미널'],
    ['session', '세션-줄'],
    ['apps', '다음에서-열기']
  ])
  for (const [kind, label] of menuScenes) {
    await openScene(kind)
    await pause(settleMs * 2)
    const count = await window.webContents.executeJavaScript(
      "document.querySelectorAll('[role=menuitem]').length"
    )
    if (!count) {
      pass.fail('menu', label, '메뉴를 열지 못함')
    }
    await pass.shot(window, 'menu', label)
    if (kind === 'apps') {
      await window.webContents.executeJavaScript(
        "Array.from(document.querySelectorAll('[role=menuitem]')).at(-1)?.click()"
      )
      await pause(settleMs * 3)
      const visible = await window.webContents.executeJavaScript(`(()=>{
         const row=document.getElementById('general-open-in-apps')
         const r=row?.getBoundingClientRect()
         return r && r.width>0 && r.top>=0 && r.top<innerHeight-40 && !!row.closest('[data-settings-section="prompt-general-more"]')
        })()`)
      if (!visible) {
        pass.fail('menu', label, '외부 앱 설정 줄로 이동하지 못함')
      }
    }
    await openScene('close')
    await pause(settleMs)
  }
  await pass.shot(window, 'menu', '앱-맞춤설정-도착')
}
