import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '../../ui/button'
import { Card } from '../../ui/card'
import { translate } from '@/i18n/i18n'
import { openAppHttpLink } from '@/lib/app-http-link-open'

type AutoUpdatedNotice = { version: string; releaseUrl: string }

/** 이 시간이 지나면 저절로 닫힌다(2026-12-19 사용자: 「알아서 사라지게 해줘... 일정 시간이 지나면」). 마우스를 올린 동안은 멈춘다. */
export const AUTO_UPDATED_NOTICE_AUTO_DISMISS_MS = 8000

// Prompt: 쉬는 중이나 앱을 끌 때 저절로 깐 뒤 처음 열 때 한 번 「… 로 업데이트했습니다 · 바뀐 점 보기」.
// 닫거나 바뀐 점을 열거나 8초가 지나 저절로 닫히면 다시 뜨지 않는다. 새 판 카드와 같은 모양 · 문구 체계를 쓴다.
export function PromptAutoUpdatedNoticeCard(): React.JSX.Element | null {
  const [notice, setNotice] = useState<AutoUpdatedNotice | null>(null)

  useEffect(() => {
    let cancelled = false
    void window.api.updater
      .getAutoUpdatedNotice?.()
      .then((value) => {
        if (!cancelled) {
          setNotice(value ?? null)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const dismiss = useCallback((): void => {
    setNotice(null)
    void window.api.updater.dismissAutoUpdatedNotice?.().catch(() => {})
  }, [])

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stopTimer = useCallback((): void => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])
  const startTimer = useCallback((): void => {
    stopTimer()
    timerRef.current = setTimeout(dismiss, AUTO_UPDATED_NOTICE_AUTO_DISMISS_MS)
  }, [dismiss, stopTimer])

  useEffect(() => {
    if (!notice) {
      return
    }
    startTimer()
    return stopTimer
  }, [notice, startTimer, stopTimer])

  if (!notice) {
    return null
  }

  return (
    <Card
      role="status"
      aria-label={translate('prompt.update.autoUpdatedTitle', 'Updated to {{version}}', {
        version: notice.version
      })}
      className="py-0 gap-0 animate-update-card-enter"
      onMouseEnter={stopTimer}
      onMouseLeave={startTimer}
    >
      <div className="flex items-center gap-2 p-4">
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">
            {translate('prompt.update.autoUpdatedTitle', 'Updated to {{version}}', {
              version: notice.version
            })}
          </span>
          <span className="text-muted-foreground"> · </span>
          <button
            type="button"
            className="cursor-pointer text-xs text-muted-foreground hover:text-foreground"
            onClick={(event) => {
              openAppHttpLink(notice.releaseUrl, { event })
              dismiss()
            }}
          >
            {translate('prompt.update.releaseNotes', 'What changed')}
          </button>
        </p>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-1.5 size-7 shrink-0"
          onClick={dismiss}
          aria-label={translate('prompt.update.dismiss', 'Close')}
        >
          <X className="size-3.5" />
        </Button>
      </div>
    </Card>
  )
}
