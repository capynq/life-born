import { iconSvg, type IconName } from './icons'

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) {
    node.className = className
  }
  if (text !== undefined) {
    node.textContent = text
  }
  return node
}

export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) {
    node.textContent = text
  }
}

export function iconButton(icon: IconName, label: string, className = 'btn'): HTMLButtonElement {
  const button = element('button', className)
  button.type = 'button'
  button.setAttribute('aria-label', label)
  button.innerHTML = iconSvg(icon)
  return button
}
