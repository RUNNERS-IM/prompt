import { traceListener } from '../runtime/rpc/listener-recovery'

export function armQuitDeadline(exit: () => void): (name: string) => void {
  // Only committed quits may force exit. Before-quit can still be vetoed by an update or a renderer.
  let stage = 'teardown'
  const deadline = setTimeout(() => {
    traceListener('quit-deadline', 'desktop', stage)
    console.warn('[shutdown] Prompt 종료 대기 시간 초과', stage)
    exit()
  }, 25000)
  deadline.unref?.()

  return (name: string) => {
    stage = name
  }
}
