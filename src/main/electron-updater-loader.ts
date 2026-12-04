import type { autoUpdater as electronUpdaterAutoUpdater } from 'electron-updater'
import { guardWindowsUpdater } from './windows-update/windows-update-guard'
import windowsUpdateKeys from './windows-update/public-keys.json'

export type ElectronAutoUpdater = typeof electronUpdaterAutoUpdater

export function loadElectronAutoUpdater(): ElectronAutoUpdater {
  // Loading validates app.getVersion(); defer until packaged-update guards pass.
  const updater = (require('electron-updater') as { autoUpdater: ElectronAutoUpdater }).autoUpdater
  if (process.platform === 'win32') {
    guardWindowsUpdater(updater, {
      app: 'im.runners.prompt',
      channel: 'stable',
      arch: process.arch,
      publicKeys: windowsUpdateKeys
    })
  }
  return updater
}
