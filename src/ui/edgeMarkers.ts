import { ART_SCALE } from '../config'
import type { EdgeSlot } from '../app/galaxyEdges'
import { element } from './dom'
import { freeOnEdge, type Box } from './edgeSlide'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

export const BOX_READ_MS = 250

interface MarkNode {
  button: HTMLButtonElement
  uid: number
  name: string
  left: number
  top: number
  angle: number
}

export class EdgeMarkers {
  private readonly layer: HTMLElement
  private readonly nodes: MarkNode[] = []
  private readonly tips: TipLayer
  private readonly onPick: (uid: number) => void
  private readonly panels: () => Element[]
  private boxes: Box[] = []
  private width = 0
  private height = 0
  private readAt = Number.NEGATIVE_INFINITY

  constructor(parent: HTMLElement, tips: TipLayer, onPick: (uid: number) => void, panels: () => Element[]) {
    this.tips = tips
    this.onPick = onPick
    this.panels = panels
    this.layer = element('div', 'edge-layer')
    this.layer.hidden = true
    parent.append(this.layer)
  }

  show(slots: readonly EdgeSlot[], n: number, at: number, inset: number): void {
    this.layer.hidden = n === 0
    if (n === 0) {
      return
    }
    if (at - this.readAt >= BOX_READ_MS) {
      this.readAt = at
      this.readBoxes()
    }
    let shown = 0
    for (let k = 0; k < n; k++) {
      const slot = slots[k]
      const spot = freeOnEdge(slot.x * ART_SCALE, slot.y * ART_SCALE, slot.vertical, this.width, this.height, inset, this.boxes)
      const node = this.nodeAt(k)
      if (spot === null) {
        node.button.hidden = true
        continue
      }
      shown++
      this.place(node, slot, spot.x, spot.y)
    }
    for (let k = n; k < this.nodes.length; k++) {
      this.nodes[k].button.hidden = true
    }
    this.layer.hidden = shown === 0
  }

  hide(): void {
    this.layer.hidden = true
  }

  private place(node: MarkNode, slot: EdgeSlot, left: number, top: number): void {
    node.button.hidden = false
    if (node.uid !== slot.uid) {
      node.uid = slot.uid
      node.button.dataset.uid = String(slot.uid)
    }
    if (node.name !== slot.name) {
      node.name = slot.name
      node.button.dataset.tip = slot.name
      node.button.setAttribute('aria-label', slot.name)
      refreshElementTip(this.tips, node.button)
    }
    if (left !== node.left) {
      node.left = left
      node.button.style.left = `${left}px`
    }
    if (top !== node.top) {
      node.top = top
      node.button.style.top = `${top}px`
    }
    node.button.classList.toggle('is-hot', slot.hot)
    if (slot.angle !== node.angle) {
      node.angle = slot.angle
      node.button.style.setProperty('--edge-angle', `${slot.angle}deg`)
    }
  }

  private readBoxes(): void {
    const origin = this.layer.getBoundingClientRect()
    this.width = origin.width
    this.height = origin.height
    const out: Box[] = []
    for (const el of this.panels()) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 && r.height === 0) {
        continue
      }
      out.push({ left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top })
    }
    this.boxes = out
  }

  private nodeAt(k: number): MarkNode {
    if (this.nodes.length > k) {
      return this.nodes[k]
    }
    const button = element('button', 'edge-mark')
    button.type = 'button'
    button.tabIndex = -1
    button.addEventListener('click', () => {
      this.onPick(node.uid)
    })
    attachElementTip(this.tips, button)
    this.layer.append(button)
    const node: MarkNode = { button, uid: -1, name: '', left: Number.NaN, top: Number.NaN, angle: Number.NaN }
    this.nodes.push(node)
    return node
  }
}
