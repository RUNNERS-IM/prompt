type Pending = { helper: HTMLElement; replay?: () => void }
const owners = new WeakMap<Document, Pending>()
const installed = new WeakSet<Document>()

export function markImeCall(
  helper: Element,
  tag: 'refresh' | 'tab-focus' | 'window-focus' | 'outside-blur' | 'deferred' | 'handoff'
): void {
  helper.dispatchEvent?.(new CustomEvent('prompt-ime-call', { detail: tag, bubbles: true }))
}

export function trackImeFocus(doc: Document): void {
  if (installed.has(doc)) {
    return
  }
  installed.add(doc)
  doc.addEventListener(
    'compositionstart',
    (event) => {
      const helper = event.target
      if (!(helper instanceof HTMLElement) || !helper.classList.contains('xterm-helper-textarea')) {
        return
      }
      const previous = owners.get(doc)
      owners.set(doc, { helper, replay: previous?.helper === helper ? previous.replay : undefined })
    },
    true
  )
  doc.addEventListener(
    'compositionend',
    (event) => {
      const owner = owners.get(doc)
      if (!owner || owner.helper !== event.target) {
        return
      }
      // 조합 확정 글자가 xterm에 전달된 다음에만 마지막 요청을 실행한다.
      setTimeout(() => {
        if (owners.get(doc) !== owner) {
          return
        }
        owners.delete(doc)
        if (owner.helper.isConnected && doc.activeElement === owner.helper) {
          owner.replay?.()
        }
      }, 0)
    },
    true
  )
  doc.addEventListener(
    'blur',
    (event) => {
      if (owners.get(doc)?.helper === event.target) {
        owners.delete(doc)
      }
    },
    true
  )
}

export function deferImeFocus(doc: Document, replay: () => void): boolean {
  const owner = owners.get(doc)
  if (!owner || !owner.helper.isConnected || owner.helper !== doc.activeElement) {
    return false
  }
  markImeCall(owner.helper, 'deferred')
  owner.replay = replay
  return true
}

if (typeof document !== 'undefined') {
  trackImeFocus(document)
}
