import type { GalaxyLabel } from '../galaxies/labels'
import { element, setText } from './dom'

const LABEL_FONT = "11px 'Pixelify Sans', ui-monospace, Menlo, monospace"
const LABEL_COLOR = '#8d99ad'
const LABEL_MAX_OPACITY = 0.6
const RING_MAX_OPACITY = 0.22
const RING_COLOR = '#8d99ad'

interface Node {
  button: HTMLButtonElement
  ring: HTMLDivElement
}

export class GalaxyLabels {
  private readonly layer: HTMLDivElement
  private readonly nodes: Node[] = []
  private hover: number | null = null

  get hovered(): number | null {
    return this.hover
  }

  constructor(parent: HTMLElement, onSelect: (uid: number) => void) {
    this.layer = element('div')
    this.layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;'
    this.layer.addEventListener('click', (event) => {
      const target = event.target
      if (!(target instanceof HTMLElement)) {
        return
      }
      const button = target.closest<HTMLButtonElement>('button[data-uid]')
      if (button !== null) {
        onSelect(Number(button.dataset.uid))
      }
    })
    parent.append(this.layer)
  }

  update(labels: readonly GalaxyLabel[]): void {
    for (let k = 0; k < labels.length; k++) {
      if (this.nodes.length <= k) {
        this.nodes.push(this.createNode())
      }
      const { button, ring } = this.nodes[k]
      const label = labels[k]
      const cx = label.x
      const cy = label.y
      const r = label.radiusPx
      button.dataset.uid = String(label.uid)
      setText(button, label.name)
      button.style.display = ''
      button.style.left = `${cx}px`
      button.style.top = `${cy}px`
      button.style.opacity = String(label.alpha * LABEL_MAX_OPACITY)
      ring.style.display = ''
      ring.style.left = `${cx - r}px`
      ring.style.top = `${cy - r}px`
      ring.style.width = `${2 * r}px`
      ring.style.height = `${2 * r}px`
      ring.style.opacity = String(label.alpha * RING_MAX_OPACITY)
    }
    for (let k = labels.length; k < this.nodes.length; k++) {
      this.nodes[k].button.style.display = 'none'
      this.nodes[k].ring.style.display = 'none'
    }
  }

  private createNode(): Node {
    const ring = element('div')
    ring.style.cssText = `position:absolute;border-radius:50%;border:1px dotted ${RING_COLOR};pointer-events:none;`
    const button = document.createElement('button')
    button.type = 'button'
    button.tabIndex = -1
    button.style.cssText =
      `position:absolute;transform:translate(-50%,-50%);pointer-events:auto;cursor:pointer;` +
      `background:none;border:0;padding:0;white-space:nowrap;font:${LABEL_FONT};color:${LABEL_COLOR};`
    button.addEventListener('pointerenter', () => {
      this.hover = Number(button.dataset.uid)
    })
    button.addEventListener('pointerleave', () => {
      this.hover = null
    })
    this.layer.append(ring, button)
    return { button, ring }
  }
}
