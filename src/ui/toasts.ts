import { element } from './dom'

const MAX_VISIBLE = 2
const LIFETIME_MS = 4000

export class Toasts {
  private readonly root: HTMLDivElement

  constructor(parent: HTMLElement) {
    this.root = element('div', 'toasts')
    this.root.setAttribute('role', 'status')
    this.root.setAttribute('aria-live', 'polite')
    parent.append(this.root)
  }

  push(messages: readonly string[]): void {
    for (const message of messages) {
      const node = element('div', 'toast', message)
      this.root.append(node)
      setTimeout(() => {
        node.remove()
      }, LIFETIME_MS)
    }
    while (this.root.childElementCount > MAX_VISIBLE) {
      this.root.firstElementChild?.remove()
    }
  }
}
