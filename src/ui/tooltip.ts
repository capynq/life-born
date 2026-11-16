import { element, setText } from './dom'

export const TOOLTIP_OFFSET_PX = 14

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
    this.node.style.left = `${cssX + (flipLeft ? -TOOLTIP_OFFSET_PX : TOOLTIP_OFFSET_PX)}px`
    this.node.style.top = `${cssY + TOOLTIP_OFFSET_PX}px`
    this.node.style.transform = flipLeft ? 'translateX(-100%)' : 'none'
    this.node.hidden = false
  }

  hide(): void {
    this.node.hidden = true
  }
}
