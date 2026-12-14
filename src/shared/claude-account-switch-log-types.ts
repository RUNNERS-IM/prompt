/** 누가 계정 바꾸기를 불렀나. auto-limit = 한도로 Prompt 가 저절로, manual = 창에서 사람이, command = prompt 명령. */
export type ClaudeAccountSwitchReason = 'auto-limit' | 'manual' | 'command'

export type ClaudeAccountSwitchLogEntry =
  | {
      event: 'switch' | 'switch-failed' | 'switch-refused'
      reason: ClaudeAccountSwitchReason
      fromAccountId: string | null
      toAccountId: string | null
      fromEmail?: string | null
      toEmail?: string | null
      /** 한도 자동일 때: 새 계정 사용량을 이 시각에 읽어 로그인이 살아 있음을 확인했다. */
      loginCheckedAt?: number | null
      error?: string
    }
  | {
      event: 'sessions'
      reason: ClaudeAccountSwitchReason
      fromEmail?: string | null
      toEmail?: string | null
      /** 이번에 따른 「계정을 바꿀 때 세션」 값. */
      policy: string
      restarted: number
      /** 옮기지 않고 둔 세션 수(일하던 세션 · 옮길 수 없는 세션). */
      kept: number
      unchecked: number
      error?: string
    }
  | {
      event: 'auto-skip'
      why: 'all-full' | 'no-checked-login' | 'busy'
      currentEmail?: string | null
    }
