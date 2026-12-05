import type { ProviderRateLimits } from '../../../../shared/rate-limit-types'
import { clampUsedPercent } from '../../../../shared/usage-percentage-display'

export function describeClaudeAccountChip({
  loaded,
  signedIn,
  expired,
  limits
}: {
  loaded: boolean
  signedIn: boolean
  expired: boolean
  limits: ProviderRateLimits | null
}): {
  kind: 'signed-out' | 'expired' | 'limited' | 'unknown' | 'normal'
  weekly: number | null
  session: number | null
} {
  const weekly = percentage(limits?.weekly?.usedPercent)
  const session = percentage(limits?.session?.usedPercent)
  if (loaded && !signedIn) {
    return { kind: 'signed-out', weekly: null, session: null }
  }
  if (expired) {
    return { kind: 'expired', weekly, session }
  }
  if (weekly !== null && (limits?.weekly?.usedPercent ?? 0) >= 100) {
    return { kind: 'limited', weekly, session }
  }
  if (weekly === null || limits?.status === 'error') {
    return { kind: 'unknown', weekly: null, session }
  }
  return { kind: 'normal', weekly, session }
}

function percentage(value: number | undefined): number | null {
  return value !== undefined && Number.isFinite(value) ? clampUsedPercent(value) : null
}
