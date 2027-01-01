import os from 'node:os'
import { app, shell } from 'electron'
import { buildPromptContactUrl } from '../../shared/prompt-upstream'

/** 「macOS 26.5」 · 「Windows 10.0.26100」 · 「Linux 6.8.0」 꼴. macOS 는 Darwin 번호가 아니라 제품 번호를 쓴다. */
export function promptContactOsName(
  platform: NodeJS.Platform = process.platform,
  systemVersion: string = process.getSystemVersion?.() ?? '',
  release: string = os.release()
): string {
  if (platform === 'darwin') {
    const [major = '', minor = '0'] = systemVersion.split('.')
    return major ? `macOS ${major}.${minor}` : 'macOS'
  }
  if (platform === 'win32') {
    return systemVersion ? `Windows ${systemVersion}` : 'Windows'
  }
  return `${platform === 'linux' ? 'Linux' : platform} ${release}`.trim()
}

export function promptContactUrl(): string {
  return buildPromptContactUrl(app.getVersion(), promptContactOsName())
}

export async function openPromptContact(): Promise<void> {
  await shell.openExternal(promptContactUrl())
}
