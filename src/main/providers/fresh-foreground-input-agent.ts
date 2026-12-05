import {
  getStrictProcessTableSnapshot,
  withEvidenceBudget
} from '../../shared/process-table-snapshot-reader'
import { resolveRemoteForegroundEvidence } from './agent-foreground-process'

export async function readFreshForegroundInputAgent(
  pid: number,
  ptyId: string,
  incarnationId: string
): Promise<string | null> {
  if (process.platform === 'win32') {
    // A ConPTY descendant does not prove which program reads the console.
    return null
  }
  try {
    const rows = await withEvidenceBudget(getStrictProcessTableSnapshot(true))
    const root = rows.find((row) => row.pid === pid)
    if (!root || root.pgid === root.tpgid) {
      return null
    }
    const evidence = resolveRemoteForegroundEvidence(
      { rootPid: pid, fallbackProcess: null },
      {
        ptyId,
        ptyIncarnationId: incarnationId,
        authorityGeneration: incarnationId,
        observationEpoch: 0,
        capturedAgeMs: 0,
        platform: process.platform
      },
      rows
    )
    return evidence.verdict === 'live' && evidence.fence.process?.pid === root.tpgid
      ? evidence.processName
      : null
  } catch {
    return null
  }
}
