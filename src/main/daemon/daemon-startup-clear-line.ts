import { compareAppVersions } from '../../shared/app-version'

const CLEAR_INPUT_LINE = '\x15'
const LEADING_CLEAR_INPUT_LINES = /^\x15+/
// 이 판부터 daemon 이 시작 명령 맨 앞 Ctrl-U 를 스크립트 밖에 둔다(9414fbd52a6).
const FIRST_DAEMON_KEEPING_CLEAR_LINE_OUTSIDE_SCRIPT = '2.6.120501'

/**
 * daemon 에 보낼 시작 명령의 맨 앞 Ctrl-U 를 맞춘다.
 * daemon 은 앱 업데이트 뒤에도 옛 판으로 계속 돈다. 2.6.120501 전 daemon 은 Ctrl-U 를 모르고
 * 명령째 실행 스크립트에 써서 `command not found: ^Uclaude` 로 실패한다(2026-12-06 m2-pro-3 ·
 * m1-max-1 · m2-pro-2, daemon 2.6.111602). 그런 daemon 이나 판을 모르는 daemon 에는 떼고 보내고,
 * 새 daemon 에는 여러 개 붙어 온 것을 하나로 줄여 보낸다.
 */
export function startupCommandForDaemon(
  command: string | undefined,
  daemonAppVersion: string | null | undefined
): string | undefined {
  if (command === undefined || !command.startsWith(CLEAR_INPUT_LINE)) {
    return command
  }
  const body = command.replace(LEADING_CLEAR_INPUT_LINES, '')
  return daemonKeepsClearLineOutsideScript(daemonAppVersion) ? `${CLEAR_INPUT_LINE}${body}` : body
}

function daemonKeepsClearLineOutsideScript(version: string | null | undefined): boolean {
  if (!version || !/^\d+\.\d+\.\d+/.test(version)) {
    return false
  }
  return compareAppVersions(version, FIRST_DAEMON_KEEPING_CLEAR_LINE_OUTSIDE_SCRIPT) >= 0
}
