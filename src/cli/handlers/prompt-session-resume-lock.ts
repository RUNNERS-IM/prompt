import { mkdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// 새 창이 대화 번호(agentSessionId)를 목록에 올리기까지 몇 초 걸린다. 그동안 같은 번호로 온
// 두 번째 resume 은 목록 검사를 지나쳐 같은 대화를 두 창에 띄운다(2026-12-06 m2-pro-3 [CAREHUB] SNS).
export const RESUME_LOCK_HOLD_MS = 90_000

/**
 * 같은 대화 번호를 이 맥에서 한 번만 다시 열게 잠근다. 잠갔으면 true.
 * 잠금은 풀지 않고 RESUME_LOCK_HOLD_MS 가 지나면 낡은 것으로 보고 다시 잡는다.
 */
export function acquireResumeLock(
  key: string,
  now = Date.now(),
  directory = join(tmpdir(), 'prompt-session-resume-locks')
): boolean {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const path = join(directory, key.replace(/[^A-Za-z0-9._:-]/g, '_'))
  try {
    writeFileSync(path, String(now), { flag: 'wx', mode: 0o600 })
    return true
  } catch {
    // 이미 있음: 낡았으면 지우고 한 번 더 잡아 본다.
  }
  try {
    if (now - statSync(path).mtimeMs < RESUME_LOCK_HOLD_MS) {
      return false
    }
    unlinkSync(path)
    writeFileSync(path, String(now), { flag: 'wx', mode: 0o600 })
    return true
  } catch {
    return false
  }
}
