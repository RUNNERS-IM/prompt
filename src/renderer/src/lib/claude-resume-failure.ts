import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { INLINE_ACTION_CLASS_NAMES } from '@/components/ui/sonner'
import {
  inspectRuntimeTerminalProcess,
  type RuntimeTerminalProcessInspection
} from '@/runtime/runtime-terminal-inspection'
import { localizedTerminalTitle } from '@/lib/terminal-default-title-label'
import { useAppStore } from '@/store'
import { isExpectedAgentProcess } from '../../../shared/agent-process-recognition'
import { isShellProcess } from '../../../shared/shell-process-detection'
import { TUI_AGENT_CONFIG } from '../../../shared/tui-agent-config'
import type { AgentResumeDiagnosticStage } from '../../../shared/agent-resume-diagnostics'
import {
  classifyAgentResumeFailure,
  type AgentResumeFailureReason
} from '../../../shared/agent-resume-failure-reason'
import type { AgentAccountRestartStartup } from './agent-account-restart-startup'
import {
  claudeResumeFailureReasonLabel,
  readFailedPaneScreen
} from './claude-resume-failure-screen'
import {
  conversationLiveInOtherTerminal,
  readLiveTerminalRows
} from './agent-conversation-live-elsewhere'

export { claudeResumeFailureReasonLabel }

export type ClaudeResumeFailure = {
  tabId: string
  leafId: string
  ptyId: string
  startup: AgentAccountRestartStartup
  failedAt: number
  reason?: AgentResumeFailureReason
}

const POLL_INTERVAL_MS = 1000
const RUNNING_POLLS_TO_CONFIRM = 5
// One empty read can span a process handoff.
const SHELL_POLLS_TO_CONFIRM = 2
const START_DEADLINE_MS = 45_000

let failures: readonly ClaudeResumeFailure[] = []
const listeners = new Set<() => void>()
const retryStartups = new Map<string, AgentAccountRestartStartup>()

// 다시 연 Claude 가 뜨는지 아직 지켜보는 창(tabId:leafId). 다시 시작 알림이 결과를 낼 때를 정한다.
const watching = new Set<string>()

// 저절로 한 번 다시 연 창(tabId:leafId). 다음 감시 결과를 그 다시 열기의 결과로 기록하고, 또 실패하면 「다시 시도」 줄을 띄운다.
const autoRetried = new Set<string>()

function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}

function publish(next: readonly ClaudeResumeFailure[]): void {
  failures = next
  notify()
}

/** Whether the resume launched in this pane is still being watched for a start or a failure. */
export function isClaudeResumeStartPending(tabId: string, leafId: string): boolean {
  return watching.has(`${tabId}:${leafId}`)
}

export function getClaudeResumeFailures(): readonly ClaudeResumeFailure[] {
  return failures
}

export function subscribeClaudeResumeFailures(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function clearFailure(ptyId: string): void {
  if (failures.some((failure) => failure.ptyId === ptyId)) {
    publish(failures.filter((failure) => failure.ptyId !== ptyId))
  }
}

function boundPtyId(pane: Pick<ClaudeResumeFailure, 'tabId' | 'leafId'>): string | undefined {
  return useAppStore.getState().terminalLayoutsByTabId[pane.tabId]?.ptyIdsByLeafId?.[pane.leafId]
}

/** 이 맥 진단 기록에만 남긴다. 기록이 실패해도 탭 동작에는 손대지 않는다. */
function recordResumeDiagnostic(
  stage: AgentResumeDiagnosticStage,
  startedAt: number,
  agent: AgentAccountRestartStartup['launchAgent'],
  reason?: AgentResumeFailureReason
): void {
  try {
    void window.api?.diagnostics
      ?.recordAgentResume?.({
        stage,
        agent,
        elapsedMs: Date.now() - startedAt,
        ...(reason ? { reason } : {})
      })
      ?.catch(() => {})
  } catch {
    // 진단 기록은 덤이다.
  }
}

type ResumeOutcome = { kind: 'running' | 'failed' | 'unknown'; agentSeen: boolean }

/** Why the shell decides: a resume that can't find its conversation prints an error and returns to the prompt. */
async function readResumeOutcome(
  pane: Pick<ClaudeResumeFailure, 'tabId' | 'leafId' | 'ptyId' | 'startup'>
): Promise<ResumeOutcome> {
  const deadline = Date.now() + START_DEADLINE_MS
  let runningPolls = 0
  let shellPolls = 0
  let atShell = false
  while (Date.now() < deadline) {
    await new Promise((resolve) => window.setTimeout(resolve, POLL_INTERVAL_MS))
    const bound = boundPtyId(pane)
    if (bound !== undefined && bound !== pane.ptyId) {
      return { kind: 'unknown', agentSeen: runningPolls > 0 }
    }
    const inspection = await inspectRuntimeTerminalProcess(pane.ptyId).catch(() => null)
    atShell = inspection !== null && showsBareShell(inspection)
    if (
      inspection?.foregroundProcess &&
      isExpectedAgentProcess(
        inspection.foregroundProcess,
        TUI_AGENT_CONFIG[pane.startup.launchAgent].expectedProcess
      )
    ) {
      runningPolls += 1
      shellPolls = 0
      if (runningPolls >= RUNNING_POLLS_TO_CONFIRM) {
        return { kind: 'running', agentSeen: true }
      }
      continue
    }
    shellPolls = atShell ? shellPolls + 1 : 0
    if (runningPolls > 0 && shellPolls >= SHELL_POLLS_TO_CONFIRM) {
      return { kind: 'failed', agentSeen: true }
    }
  }
  return { kind: atShell ? 'failed' : 'unknown', agentSeen: runningPolls > 0 }
}

/** Why evidence too: a host that verified its table reports a bare shell as no process at all. */
function showsBareShell(inspection: RuntimeTerminalProcessInspection): boolean {
  return inspection.foregroundProcess
    ? isShellProcess(inspection.foregroundProcess)
    : inspection.foregroundProcessEvidence?.verdict === 'live'
}

function tabTitle(tabId: string): string | undefined {
  for (const tabs of Object.values(useAppStore.getState().tabsByWorktree)) {
    const tab = tabs.find((candidate) => candidate.id === tabId)
    if (tab) {
      return tab.customTitle ?? localizedTerminalTitle(tab.title)
    }
  }
  return undefined
}

function toastId(ptyId: string): string {
  return `claude-resume-failed:${ptyId}`
}

function reportFailure(failure: ClaudeResumeFailure): void {
  publish([...failures.filter((other) => other.ptyId !== failure.ptyId), failure])
  toast.error(translate('prompt.sessionRow.resumeFailed', "Couldn't reopen this session"), {
    id: toastId(failure.ptyId),
    description:
      [tabTitle(failure.tabId), failure.reason && claudeResumeFailureReasonLabel(failure.reason)]
        .filter(Boolean)
        .join(' · ') || undefined,
    classNames: INLINE_ACTION_CLASS_NAMES,
    action: {
      label: translate('prompt.sessionRow.retryResume', 'Try again'),
      onClick: () => retryClaudeResume(failure.ptyId)
    }
  })
}

/** Watches a just-launched Claude resume and reports it only when the terminal is back at its shell. */
export function watchClaudeResumeStart(
  pane: Pick<ClaudeResumeFailure, 'tabId' | 'leafId' | 'ptyId' | 'startup'>
): void {
  clearFailure(pane.ptyId)
  const key = `${pane.tabId}:${pane.leafId}`
  const wasAutoRetry = autoRetried.delete(key)
  const startedAt = Date.now()
  watching.add(key)
  notify()
  void readResumeOutcome(pane)
    .then(async (outcome) => {
      if (outcome.kind === 'failed' && boundPtyId(pane) === pane.ptyId) {
        const reason = classifyAgentResumeFailure(
          await readFailedPaneScreen(pane),
          outcome.agentSeen
        )
        if (boundPtyId(pane) !== pane.ptyId) {
          return
        }
        recordResumeDiagnostic(
          wasAutoRetry ? 'auto-retry-failed' : 'resume-failed',
          startedAt,
          pane.startup.launchAgent,
          reason
        )
        if (!wasAutoRetry && AUTO_RETRY_REASONS.has(reason)) {
          scheduleAutoRetry(pane, key)
          return
        }
        reportFailure({ ...pane, failedAt: Date.now(), reason })
      } else if (outcome.kind === 'running' && wasAutoRetry) {
        recordResumeDiagnostic('auto-retry-recovered', startedAt, pane.startup.launchAgent)
      }
    })
    .finally(() => {
      watching.delete(key)
      notify()
    })
}

type ResumePane = Pick<ClaudeResumeFailure, 'tabId' | 'leafId' | 'ptyId' | 'startup'>

/** 저절로 다시 열기 직전: 같은 대화가 다른 터미널에서 살아 있으면 열지 않고 기록만 남긴다. */
async function autoReopenAllowed(pane: ResumePane, startedAt: number): Promise<boolean> {
  const live = conversationLiveInOtherTerminal(
    await readLiveTerminalRows(),
    pane.startup.launchAgent,
    pane.startup.resumeProviderSession?.id,
    pane.ptyId
  )
  if (live === true) {
    recordResumeDiagnostic('skipped-live-elsewhere', startedAt, pane.startup.launchAgent)
    return false
  }
  return true
}

/**
 * 재부팅 뒤 명령 없이 맨 셸로 복원된 탭인데 마지막 저장 때 Claude 대화가 붙어 있었으면,
 * 45초 뒤에도 셸에 머물러 있을 때 그 대화를 한 번 저절로 다시 연다.
 * 다시 연 탭은 watchClaudeResumeStart 가 이어 받아, 또 실패하면 「다시 시도」 줄을 띄운다.
 */
export function watchBareShellClaudeRestore(
  pane: Pick<ClaudeResumeFailure, 'tabId' | 'leafId' | 'ptyId' | 'startup'>
): void {
  const key = `${pane.tabId}:${pane.leafId}`
  const startedAt = Date.now()
  void readResumeOutcome(pane).then(async (outcome) => {
    // 셸에 머문 경우만 다시 연다. 사용자가 직접 Claude 나 다른 프로그램을 켰으면 손대지 않는다.
    if (outcome.kind !== 'failed' || boundPtyId(pane) !== pane.ptyId) {
      return
    }
    if (!(await autoReopenAllowed(pane, startedAt)) || boundPtyId(pane) !== pane.ptyId) {
      return
    }
    recordResumeDiagnostic('bare-shell-auto-retry', startedAt, pane.startup.launchAgent)
    autoRetried.add(key)
    retryStartups.set(pane.ptyId, pane.startup)
    useAppStore.getState().queuePaneAccountRestarts([pane.ptyId], pane.startup.launchAgent)
  })
}

/**
 * 여러 세션이 한꺼번에 다시 열리다 시작하지 못했거나 바로 꺼진 경우는 잠시 뒤 다시 열면 풀리는 일이 많다.
 * 그런 실패만 한 번 저절로 다시 연다. 대화 기록 없음 · 시작 명령 오류는 다시 해도 같으므로 바로 「다시 시도」 줄을 띄운다.
 * 여러 탭이 같은 때 실패해도 한꺼번에 다시 켜지지 않게 조금씩 간격을 둔다.
 */
const AUTO_RETRY_REASONS: ReadonlySet<AgentResumeFailureReason> = new Set([
  'did-not-start',
  'agent-exited'
])
const AUTO_RETRY_BASE_DELAY_MS = 5_000
const AUTO_RETRY_STAGGER_MS = 3_000
let pendingAutoRetries = 0
const autoRetryTimers = new Set<ReturnType<typeof setTimeout>>()

export function resetClaudeResumeAutoRetriesForTests(): void {
  for (const timer of autoRetryTimers) {
    clearTimeout(timer)
  }
  autoRetryTimers.clear()
  pendingAutoRetries = 0
  autoRetried.clear()
}

function scheduleAutoRetry(
  pane: Pick<ClaudeResumeFailure, 'tabId' | 'leafId' | 'ptyId' | 'startup'>,
  key: string
): void {
  const delay = AUTO_RETRY_BASE_DELAY_MS + pendingAutoRetries * AUTO_RETRY_STAGGER_MS
  pendingAutoRetries += 1
  const startedAt = Date.now()
  const timer = setTimeout(async () => {
    autoRetryTimers.delete(timer)
    pendingAutoRetries -= 1
    // 그사이 사용자가 탭을 닫았거나 다른 것을 켰으면 손대지 않는다.
    if (boundPtyId(pane) !== pane.ptyId) {
      return
    }
    if (!(await autoReopenAllowed(pane, startedAt)) || boundPtyId(pane) !== pane.ptyId) {
      return
    }
    autoRetried.add(key)
    retryStartups.set(pane.ptyId, pane.startup)
    useAppStore.getState().queuePaneAccountRestarts([pane.ptyId], pane.startup.launchAgent)
  }, delay)
  autoRetryTimers.add(timer)
}

export function retryClaudeResume(ptyId: string): void {
  const failure = failures.find((candidate) => candidate.ptyId === ptyId)
  if (!failure) {
    return
  }
  clearFailure(ptyId)
  toast.dismiss(toastId(ptyId))
  retryStartups.set(ptyId, failure.startup)
  useAppStore.getState().queuePaneAccountRestarts([ptyId], failure.startup.launchAgent)
}

/** The failed launch to repeat; its status and sleeping record may already be gone. */
export function takeClaudeResumeRetryStartup(ptyId: string): AgentAccountRestartStartup | null {
  const startup = retryStartups.get(ptyId) ?? null
  retryStartups.delete(ptyId)
  return startup
}
