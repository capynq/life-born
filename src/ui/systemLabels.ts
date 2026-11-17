import type { SystemLabel } from '../render/planets'
import { ART_SCALE } from '../config'
import { element, setText } from './dom'

const LABEL_FONT = "12px 'Pixelify Sans', ui-monospace, Menlo, monospace"
const LABEL_COLOR = '#c0cbdc'

export class SystemLabels {
  private readonly layer: HTMLDivElement
  private readonly nodes: HTMLDivElement[] = []

  constructor(parent: HTMLElement) {
    this.layer = element('div')
    this.layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;'
    parent.append(this.layer)
  }

  update(labels: readonly SystemLabel[]): void {
    for (let k = 0; k < labels.length; k++) {
      if (this.nodes.length <= k) {
        const node = element('div')
        node.style.cssText = `position:absolute;white-space:nowrap;font:${LABEL_FONT};color:${LABEL_COLOR};`
        this.layer.append(node)
        this.nodes.push(node)
      }
      const node = this.nodes[k]
      setText(node, labels[k].text)
      node.style.display = ''
      node.style.left = `${labels[k].x * ART_SCALE}px`
      node.style.top = `${labels[k].y * ART_SCALE}px`
    }
    for (let k = labels.length; k < this.nodes.length; k++) {
      this.nodes[k].style.display = 'none'
    }
  }
}
