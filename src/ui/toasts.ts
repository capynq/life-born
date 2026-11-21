import { element } from './dom'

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

export class Toasts {
  private readonly root: HTMLDivElement
  private readonly stack = new ToastStack()
  private readonly nodes = new Map<number, HTMLDivElement>()

  constructor(parent: HTMLElement) {
    this.root = element('div', 'toasts')
    this.root.setAttribute('role', 'status')
    this.root.setAttribute('aria-live', 'polite')
    parent.append(this.root)
  }

  push(messages: readonly string[], onClick?: () => void): void {
    for (const message of messages) {
      this.show('event', message, onClick)
    }
  }

  hint(text: string): void {
    this.show('hint', text)
  }

  clearEvents(): void {
    for (const item of this.stack.clearEvents()) {
      this.drop(item.id)
    }
  }

  private show(kind: ToastKind, text: string, onClick?: () => void): void {
    const { item, evicted } = this.stack.add(kind, text)
    const node = element('div', 'toast', text)
    if (onClick !== undefined) {
      node.classList.add('is-action')
      node.style.cursor = 'pointer'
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
  }

  private drop(id: number): void {
    this.stack.remove(id)
    this.nodes.get(id)?.remove()
    this.nodes.delete(id)
  }
}
