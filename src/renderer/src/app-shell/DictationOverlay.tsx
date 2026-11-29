import { lazy, Suspense } from 'react'
import { useAppStore } from '../store'
import { OverlayBoundary } from './app-root-surface-boundaries'
import { selectAppRootSurfaceVoiceEnabled } from './app-root-surface-settings'

const DictationController = lazy(() =>
  import('../components/dictation/DictationController').then((module) => ({
    default: module.DictationController
  }))
)

export function DictationOverlay({ resetKey }: { resetKey: string }): React.JSX.Element | null {
  const voiceEnabled = useAppStore(selectAppRootSurfaceVoiceEnabled)
  const dictationState = useAppStore((state) => state.dictationState)

  if (!voiceEnabled && dictationState === 'idle') {
    return null
  }

  return (
    <Suspense fallback={null}>
      <OverlayBoundary boundaryId="overlay.dictation" resetKey={resetKey}>
        <DictationController />
      </OverlayBoundary>
    </Suspense>
  )
}
