import { element } from './dom'
import { iconSvg } from './icons'

const MAX_VISIBLE = 2
const LIFETIME_MS = 5500

export type ToastKind = 'event' | 'hint'

export interface ToastItem {
  readonly id: number
  readonly kind: ToastKind
  readonly text: string
}

export class ToastStack {
  private items: ToastItem[] = []
  private nextId = 1

  get visible(): readonly ToastItem[] {
    return this.items
  }

  add(kind: ToastKind, text: string): { item: ToastItem; evicted: ToastItem[] } {
    const item: ToastItem = { id: this.nextId++, kind, text }
    this.items.push(item)
    const evicted = this.items.splice(0, Math.max(0, this.items.length - MAX_VISIBLE))
    return { item, evicted }
  }

  remove(id: number): void {
    this.items = this.items.filter((item) => item.id !== id)
  }

  clearEvents(): ToastItem[] {
    const removed = this.items.filter((item) => item.kind === 'event')
    this.items = this.items.filter((item) => item.kind === 'hint')
    return removed
  }
}

/* A toast lying over the view does not take the wheel from it (LB-126): the wheel goes on to whatever is drawn under the toast. */
export function passWheel(root: HTMLElement, event: WheelEvent): void {
  const lifted: [HTMLElement, string][] = []
  let under = document.elementFromPoint(event.clientX, event.clientY)
  while (under instanceof HTMLElement && root.contains(under) && lifted.length < 8) {
    lifted.push([under, under.style.pointerEvents])
    under.style.pointerEvents = 'none'
    under = document.elementFromPoint(event.clientX, event.clientY)
  }
  for (const [node, was] of lifted) {
    node.style.pointerEvents = was
  }
  if (under === null || root.contains(under)) {
    return
  }
  event.preventDefault()
  under.dispatchEvent(new WheelEvent('wheel', event))
}

export class Toasts {
  private readonly root: HTMLDivElement
  private readonly stack = new ToastStack()
  private readonly nodes = new Map<number, HTMLDivElement>()

  constructor(parent: HTMLElement) {
    this.root = element('div', 'toasts')
    this.root.setAttribute('role', 'status')
    this.root.setAttribute('aria-live', 'polite')
    this.root.addEventListener('wheel', (event) => passWheel(this.root, event), { passive: false })
    parent.append(this.root)
  }

  push(messages: readonly string[], onClick?: () => void, picture?: HTMLElement): void {
    for (const message of messages) {
      this.show('event', message, onClick, picture)
    }
  }

  /* The answer takes the hint away before its time. */
  hint(text: string): () => void {
    const id = this.show('hint', text)
    return () => this.drop(id)
  }

  clearEvents(): void {
    for (const item of this.stack.clearEvents()) {
      this.drop(item.id)
    }
  }

  private show(kind: ToastKind, text: string, onClick?: () => void, picture?: HTMLElement): number {
    const { item, evicted } = this.stack.add(kind, text)
    const node = element('div', 'toast', text)
    if (picture !== undefined) {
      node.classList.add('is-pictured')
      node.prepend(picture)
    }
    if (onClick !== undefined) {
      node.classList.add('is-action')
      node.style.cursor = 'pointer'
      const next = element('span', 'toast-next')
      next.setAttribute('aria-hidden', 'true')
      next.innerHTML = iconSvg('next')
      node.append(next)
      node.addEventListener('click', onClick)
    }
    this.root.append(node)
    this.nodes.set(item.id, node)
    for (const old of evicted) {
      this.drop(old.id)
    }
    setTimeout(() => {
      this.drop(item.id)
    }, LIFETIME_MS)
    return item.id
  }

  private drop(id: number): void {
    this.stack.remove(id)
    this.nodes.get(id)?.remove()
    this.nodes.delete(id)
  }
}
