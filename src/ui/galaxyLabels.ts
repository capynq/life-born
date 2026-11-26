import type { GalaxyLabel } from '../galaxies/labels'
import { element, setText } from './dom'

export class GalaxyLabels {
  private readonly layer: HTMLDivElement
  private readonly nodes: HTMLButtonElement[] = []
  private hover: number | null = null
  private canvasHover: number | null = null

  get hovered(): number | null {
    return this.hover ?? this.canvasHover
  }

  /* The galaxy outline under the pointer on the canvas highlights the galaxy just as its label does. */
  hoverFromCanvas(uid: number | null): void {
    this.canvasHover = uid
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

  update(labels: readonly GalaxyLabel[], selected: number | null = null): void {
    for (let k = 0; k < labels.length; k++) {
      if (this.nodes.length <= k) {
        this.nodes.push(this.createNode())
      }
      const button = this.nodes[k]
      const label = labels[k]
      button.dataset.uid = String(label.uid)
      setText(button, label.name)
      button.style.display = ''
      button.style.left = `${label.x}px`
      button.style.top = `${label.y}px`
      button.style.setProperty('--label-alpha', String(label.alpha))
      button.classList.toggle('is-selected', label.uid === selected)
      button.classList.toggle('is-forming', label.forming)
    }
    for (let k = labels.length; k < this.nodes.length; k++) {
      this.nodes[k].style.display = 'none'
    }
  }

  private createNode(): HTMLButtonElement {
    const button = element('button', 'galaxy-label')
    button.type = 'button'
    button.tabIndex = -1
    button.addEventListener('pointerenter', () => {
      this.hover = Number(button.dataset.uid)
    })
    button.addEventListener('pointerleave', () => {
      this.hover = null
    })
    this.layer.append(button)
    return button
  }
}
