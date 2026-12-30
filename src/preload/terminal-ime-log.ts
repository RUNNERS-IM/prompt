import { ipcRenderer } from 'electron'

export function watchTerminalIme(): void {
  if (process.platform !== 'darwin') {
    return
  }
  const composing = new WeakSet<EventTarget>()
  const lastOutput = new WeakMap<EventTarget, number>()
  document.addEventListener(
    'prompt-terminal-output',
    (event) => {
      if (event.target) {
        lastOutput.set(event.target, performance.now())
      }
    },
    true
  )
  for (const kind of [
    'compositionstart',
    'compositionupdate',
    'compositionend',
    'beforeinput',
    'input',
    'focus',
    'blur',
    'prompt-ime-call'
  ]) {
    document.addEventListener(
      kind,
      (event) => {
        const target = event.target
        if (
          !(target instanceof HTMLTextAreaElement) ||
          !target.classList.contains('xterm-helper-textarea')
        ) {
          return
        }
        if (kind === 'compositionstart') {
          composing.add(target)
        }
        const data =
          event instanceof InputEvent || event instanceof CompositionEvent ? (event.data ?? '') : ''
        const tag =
          kind === 'prompt-ime-call' ? (event instanceof CustomEvent ? event.detail : null) : kind
        if (
          typeof tag === 'string' &&
          [
            'refresh',
            'tab-focus',
            'window-focus',
            'outside-blur',
            'deferred',
            'handoff',
            kind
          ].includes(tag)
        ) {
          ipcRenderer.send(
            'terminal:ime-stats',
            tag,
            data.length,
            /^[\u1100-\u11ff\u3130-\u318f]$/u.test(data),
            composing.has(target),
            performance.now() - (lastOutput.get(target) ?? -Infinity) < 250
          )
        }
        if (kind === 'compositionend' || kind === 'blur') {
          composing.delete(target)
        }
      },
      true
    )
  }
}
