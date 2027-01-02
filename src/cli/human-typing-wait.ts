import { resolveCliLocale } from './command-tree/cli-surface'
import { RuntimeClientError } from './runtime-client'

// Prompt: 사람이 그 세션 입력칸에 쓰는 중이면 앱이 terminal_user_typing 으로 글을 넣지 않는다.
// 그때는 2초마다 다시 보내며 기다리고, 10분이 지나도 쓰는 중이면 보내지 않고 끝낸다(2027-01-02).
export const HUMAN_TYPING_RETRY_MS = 2_000
export const HUMAN_TYPING_MAX_WAIT_MS = 10 * 60_000

export async function callWaitingForHumanTyping<T>(
  call: () => Promise<T>,
  deps: {
    sleep?: (ms: number) => Promise<void>
    now?: () => number
    notify?: (message: string) => void
  } = {}
): Promise<T> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const now = deps.now ?? Date.now
  const notify = deps.notify ?? ((message: string) => process.stderr.write(`${message}\n`))
  const ko = resolveCliLocale() === 'ko'
  const started = now()
  let notified = false
  for (;;) {
    try {
      return await call()
    } catch (error) {
      if (!(error instanceof RuntimeClientError) || error.code !== 'terminal_user_typing') {
        throw error
      }
      if (now() - started >= HUMAN_TYPING_MAX_WAIT_MS) {
        throw new RuntimeClientError(
          'terminal_user_typing',
          ko
            ? '사람이 이 세션 입력칸에 쓰는 중이라 10분 동안 기다렸지만 끝나지 않아 보내지 않았습니다.'
            : 'Someone kept typing in this session for 10 minutes, so nothing was sent.'
        )
      }
      if (!notified) {
        notified = true
        notify(
          ko
            ? '사람이 이 세션 입력칸에 쓰는 중이라 다 쓸 때까지 기다렸다 보냅니다.'
            : 'Someone is typing in this session; waiting until they finish before sending.'
        )
      }
      await sleep(HUMAN_TYPING_RETRY_MS)
    }
  }
}
