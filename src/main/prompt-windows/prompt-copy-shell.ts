import type { Store } from '../persistence'
import { resolveWindowsShellStartupFamily } from '../../shared/windows-terminal-shell'

export function copyCommandShell(store: Store | null) {
  return process.platform === 'win32'
    ? resolveWindowsShellStartupFamily(store?.getSettings()?.terminalWindowsShell)
    : 'posix'
}
