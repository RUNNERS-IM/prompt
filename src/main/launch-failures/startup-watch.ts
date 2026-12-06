import { judgeStartup, type StartupFailureReason } from './startup-verdict'

const CHECK_MS = 1_000
const RETRY_MS = 20_000

type Attempt = {
  paneId: string
  attemptId: string
  commandName: string
  sentAt: number
  retryCount: number
}

type Evidence = Parameters<typeof judgeStartup>[0]
type Sample = Pick<Evidence, 'foreground' | 'outputSinceStart' | 'exitCode' | 'userIntervened'>

type StartupWatchPorts = {
  read: (attempt: Attempt) => Promise<Sample | null>
  canRetry: (attempt: Attempt) => Promise<boolean>
  retry: (attempt: Attempt) => Promise<Attempt | null>
  report: (attempt: Attempt, reason: StartupFailureReason) => void
  show: (attempt: Attempt, reason: StartupFailureReason) => void
}

/** 한 분할 창에서 가장 최근 시작만 판정한다. 이전 시도의 확인과 예약은 새 시작에 손댈 수 없다. */
export class StartupWatch {
  private readonly active = new Map<string, AbortController>()

  constructor(private readonly ports: StartupWatchPorts) {}

  start(attempt: Attempt): void {
    this.cancel(attempt.paneId)
    const controller = new AbortController()
    this.active.set(attempt.paneId, controller)
    void this.watch(attempt, controller.signal)
      .catch(() => {})
      .finally(() => {
        if (this.active.get(attempt.paneId) === controller) {
          this.active.delete(attempt.paneId)
        }
      })
  }

  cancel(paneId: string): void {
    this.active.get(paneId)?.abort()
    this.active.delete(paneId)
  }

  private async watch(attempt: Attempt, signal: AbortSignal): Promise<void> {
    let startedAt: number | null = null
    while (await wait(CHECK_MS, signal)) {
      const sample = await this.ports.read(attempt)
      if (!sample || signal.aborted) {
        return
      }
      const now = Date.now()
      if (sample.foreground === 'agent') {
        startedAt ??= now
      }
      const verdict = judgeStartup({ ...attempt, ...sample, startedAt }, now)
      if (verdict.kind === 'watch') {
        continue
      }
      if (verdict.kind === 'failed') {
        await this.handleFailure(attempt, verdict.reason, signal)
      }
      return
    }
  }

  private async handleFailure(
    attempt: Attempt,
    reason: StartupFailureReason,
    signal: AbortSignal
  ): Promise<void> {
    this.ports.report(attempt, reason)
    if (reason !== 'command-missing' && attempt.retryCount === 0) {
      if (!(await wait(RETRY_MS, signal))) {
        return
      }
      if (!(await this.ports.canRetry(attempt)) || signal.aborted) {
        return
      }
      const next = await this.ports.retry(attempt)
      if (signal.aborted) {
        return
      }
      if (next && next.paneId === attempt.paneId && next.attemptId !== attempt.attemptId) {
        await this.watch({ ...next, retryCount: 1 }, signal)
        return
      }
    }
    this.ports.show(attempt, reason)
  }
}

function wait(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false)
      return
    }
    const cancel = () => {
      clearTimeout(timer)
      resolve(false)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel)
      resolve(true)
    }, ms)
    signal.addEventListener('abort', cancel, { once: true })
  })
}
