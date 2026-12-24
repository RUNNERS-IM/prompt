import { isClaudeConversationRunning } from '../../../claude-accounts/claude-running-session-cache'
import { suppressSavedResumeLaunch, type ResumeSpawnAdmission } from './saved-resume-admission'

/** Whether a process on this Mac already runs the conversation; null when that could not be read. */
export type ConversationRunningProbe = (agent: string, sessionId: string) => Promise<boolean | null>

const defaultConversationRunning: ConversationRunningProbe = async (agent, sessionId) =>
  agent === 'claude' && sessionId ? isClaudeConversationRunning(sessionId) : false

/**
 * An automatic restore never starts a second process on a conversation one already runs.
 * The refusal is `unverifiable`, which keeps the pane's resume handle, so it can be resumed by
 * hand once that process ends.
 * Why: 2026-12-24 m3-pro-1 restored 19 tabs into new Claude processes while the old ones, cut off
 * from their tabs, kept running the same conversations with their background work.
 */
export async function refuseIfConversationRunning(
  admission: ResumeSpawnAdmission | null,
  args: Parameters<typeof suppressSavedResumeLaunch>[0],
  options: Parameters<typeof suppressSavedResumeLaunch>[1],
  conversationRunning: ConversationRunningProbe = defaultConversationRunning
): Promise<ResumeSpawnAdmission | null> {
  if (admission?.verdict !== 'admitted') {
    return admission
  }
  const { agent, providerSession } = admission.refused
  if ((await conversationRunning(agent, providerSession.id)) !== true) {
    return admission
  }
  console.warn('[pty] automatic restore skipped: the conversation already runs in another terminal')
  suppressSavedResumeLaunch(args, options)
  return { ...admission, verdict: 'unverifiable' }
}
