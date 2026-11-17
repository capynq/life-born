import { element, setText } from './dom'

export const TOOLTIP_OFFSET_PX = 12

export class BodyTooltip {
  private readonly node: HTMLDivElement

  constructor(parent: HTMLElement) {
    this.node = element('div', 'tooltip')
    this.node.hidden = true
    parent.append(this.node)
  }

  show(text: string, cssX: number, cssY: number): void {
    setText(this.node, text)
    const flipLeft = cssX > window.innerWidth - 220
    setStyle(this.node, 'left', `${cssX + (flipLeft ? -TOOLTIP_OFFSET_PX : TOOLTIP_OFFSET_PX)}px`)
    setStyle(this.node, 'top', `${cssY + TOOLTIP_OFFSET_PX}px`)
    setStyle(this.node, 'transform', flipLeft ? 'translateX(-100%)' : 'none')
    if (this.node.hidden) {
      this.node.hidden = false
    }
  }

  hide(): void {
    if (!this.node.hidden) {
      this.node.hidden = true
    }
  }
}

function setStyle(node: HTMLElement, property: 'left' | 'top' | 'transform', value: string): void {
  if (node.style[property] !== value) {
    node.style[property] = value
  }
}
