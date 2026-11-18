import { ART_SCALE } from '../config'
import { attachElementTip, type TipLayer } from './tooltip'

export const EDGE_MARK_PX = 9
const LABEL_GAP_PX = 30
const SVG_NS = 'http://www.w3.org/2000/svg'

export class EdgeMarker {
  readonly el: HTMLButtonElement
  private readonly chevron: SVGSVGElement
  private readonly label: HTMLSpanElement

  constructor(parent: HTMLElement, tips: TipLayer, onClick: () => void) {
    this.el = document.createElement('button')
    this.el.type = 'button'
    this.el.className = 'edge-marker'
    this.el.hidden = true
    const size = EDGE_MARK_PX * ART_SCALE
    this.el.style.cssText = `position:fixed;width:${size}px;height:${size}px;margin:0;padding:0;border:0;background:none;color:inherit;cursor:pointer;pointer-events:auto;z-index:var(--z-tip);transform:translate(-50%,-50%);`
    this.chevron = document.createElementNS(SVG_NS, 'svg')
    this.chevron.setAttribute('width', String(size))
    this.chevron.setAttribute('height', String(size))
    this.chevron.setAttribute('viewBox', '-4.5 -4.5 9 9')
    this.chevron.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;opacity:0.72;transform-origin:50% 50%;'
    const shape = document.createElementNS(SVG_NS, 'path')
    shape.setAttribute('d', 'M-4 -4 L3 0 L-4 4 L-2 0 Z')
    shape.setAttribute('fill', 'currentColor')
    this.chevron.appendChild(shape)
    this.label = document.createElement('span')
    this.label.style.cssText = 'position:absolute;transform:translate(-50%,-50%);white-space:nowrap;font-size:12px;line-height:1;padding:3px 5px;border-radius:2px;background:rgba(6,9,18,0.82);color:#dfe7ff;opacity:0.9;pointer-events:none;'
    this.label.style.left = '50%'
    this.label.style.top = '50%'
    this.el.append(this.chevron, this.label)
    this.el.addEventListener('click', (event) => {
      event.stopPropagation()
      onClick()
    })
    attachElementTip(tips, this.el)
    parent.appendChild(this.el)
  }

  show(artX: number, artY: number, angle: number, name: string, tip: string): void {
    const x = artX * ART_SCALE
    const y = artY * ART_SCALE
    this.el.hidden = false
    this.el.style.left = `${x}px`
    this.el.style.top = `${y}px`
    this.el.dataset.tip = tip
    this.chevron.style.transform = `rotate(${(angle * 180) / Math.PI}deg)`
    this.label.textContent = name
    this.label.style.left = `calc(50% + ${-Math.cos(angle) * LABEL_GAP_PX}px)`
    this.label.style.top = `calc(50% + ${-Math.sin(angle) * LABEL_GAP_PX}px)`
  }

  hide(): void {
    this.el.hidden = true
  }
}
