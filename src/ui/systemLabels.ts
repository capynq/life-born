import { element, setText } from './dom'

export interface NameTag {
  text: string
  x: number
  y: number
}

/* The planets' names, each at the place the tag board gave it (CSS px). */
export class SystemLabels {
  private readonly layer: HTMLDivElement
  private readonly nodes: HTMLDivElement[] = []

  constructor(parent: HTMLElement) {
    this.layer = element('div')
    this.layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;'
    parent.append(this.layer)
  }

  update(labels: readonly NameTag[]): void {
    for (let k = 0; k < labels.length; k++) {
      if (this.nodes.length <= k) {
        const node = element('div', 'system-label')
        this.layer.append(node)
        this.nodes.push(node)
      }
      const node = this.nodes[k]
      setText(node, labels[k].text)
      node.style.display = ''
      node.style.left = `${labels[k].x}px`
      node.style.top = `${labels[k].y}px`
    }
    for (let k = labels.length; k < this.nodes.length; k++) {
      this.nodes[k].style.display = 'none'
    }
  }
}
