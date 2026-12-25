import { Kind } from '../sim/bodies'
import { element, setText } from './dom'
import type { PairDisplay } from '../systems/pairDisplay'
import { kindName, pairMassText, solarMassText } from './describe'

const SOLAR_MASS_HOVER: ReadonlySet<number> = new Set<number>([Kind.Star, Kind.BlackHole, Kind.WhiteDwarf, Kind.NeutronStar])

export function hoverTextOf(kind: number, mass: number, flags = 0, progenitor = 0, pair: PairDisplay | null = null, central = false, name = kindName(kind, flags, mass)): string {
  if (!SOLAR_MASS_HOVER.has(kind)) {
    return name
  }
  if (pair !== null) {
    return `${name} · ${pairMassText(pair)}`
  }
  return `${name} · ${solarMassText(kind, mass, progenitor, central)}`
}

export const TOOLTIP_OFFSET_PX = 12
export const TOOLTIP_EDGE_PX = 4
export const TOOLTIP_FLIP_PX = 220

export const Z_SCALE = {
  canvas: 1,
  veil: 5,
  panel: 10,
  codex: 15,
  hint: 20,
  popover: 30,
  tip: 40,
} as const

export interface Box {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export interface Size {
  readonly width: number
  readonly height: number
}

export type TipAnchor = { readonly kind: 'point'; readonly x: number; readonly y: number } | { readonly kind: 'element'; readonly box: Box }

export type TipTone = 'plain' | 'warn'

export type TipOwner = object

export function anchorPlacement(anchor: Box, tip: Size, view: Size): { left: number; top: number } {
  const maxLeft = Math.max(TOOLTIP_EDGE_PX, view.width - tip.width - TOOLTIP_EDGE_PX)
  const centred = anchor.left + anchor.width / 2 - tip.width / 2
  const left = Math.min(maxLeft, Math.max(TOOLTIP_EDGE_PX, centred))
  const above = anchor.top - TOOLTIP_OFFSET_PX - tip.height
  const top = above >= TOOLTIP_EDGE_PX ? above : anchor.top + anchor.height + TOOLTIP_OFFSET_PX
  return { left, top }
}

export function pointFlips(cssX: number, viewWidth: number): boolean {
  return cssX > viewWidth - TOOLTIP_FLIP_PX
}

function currentViewport(): Size {
  return { width: window.innerWidth, height: window.innerHeight }
}

/* Whether a tip's anchor is still on screen: in the page and not hidden by itself or an ancestor. */
function onScreen(el: Element): boolean {
  return el.isConnected && (typeof el.checkVisibility !== 'function' || el.checkVisibility())
}

const isElement = (owner: TipOwner): owner is Element => 'isConnected' in owner && 'getBoundingClientRect' in owner

export class TipLayer {
  private readonly node: HTMLDivElement
  private readonly viewport: () => Size
  private owner: TipOwner | null = null
  /* The element the tip belongs to (an element owner, or a host a point tip names): when it leaves the screen without a pointerleave, the tip goes with it (LB-130). */
  private host: Element | null = null
  private watching = false

  constructor(node: HTMLDivElement, viewport: () => Size = currentViewport) {
    this.node = node
    this.viewport = viewport
    this.node.hidden = true
  }

  owns(owner: TipOwner): boolean {
    return this.owner === owner
  }

  show(owner: TipOwner, text: string, anchor: TipAnchor, tone: TipTone = 'plain', host: Element | null = null): void {
    this.owner = owner
    this.host = host ?? (isElement(owner) ? owner : null)
    this.watch()
    setText(this.node, text)
    this.node.dataset.tone = tone
    this.node.hidden = false
    this.raise()
    if (anchor.kind === 'point') {
      this.placePoint(anchor.x, anchor.y)
    } else {
      this.placeAbove(anchor.box)
    }
  }

  hide(owner: TipOwner): void {
    if (this.owner !== owner) {
      return
    }
    this.clear()
  }

  clear(): void {
    this.owner = null
    this.host = null
    this.node.hidden = true
  }

  private watch(): void {
    if (this.watching || this.host === null || typeof requestAnimationFrame !== 'function') {
      return
    }
    this.watching = true
    const look = (): void => {
      if (this.host === null) {
        this.watching = false
        return
      }
      if (!onScreen(this.host)) {
        this.watching = false
        this.clear()
        return
      }
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  }

  private raise(): void {
    const parent = this.node.parentElement
    if (parent !== null && parent.lastElementChild !== this.node) {
      parent.append(this.node)
    }
  }

  private placePoint(cssX: number, cssY: number): void {
    const view = this.viewport()
    const flip = pointFlips(cssX, view.width)
    this.node.dataset.anchor = 'point'
    setStyle(this.node, 'left', '0px')
    const width = this.node.offsetWidth || 0
    setStyle(this.node, 'top', `${cssY + TOOLTIP_OFFSET_PX}px`)
    if (width > 0) {
      const start = flip ? cssX - TOOLTIP_OFFSET_PX - width : cssX + TOOLTIP_OFFSET_PX
      setStyle(this.node, 'left', `${Math.min(Math.max(TOOLTIP_EDGE_PX, view.width - width - TOOLTIP_EDGE_PX), Math.max(TOOLTIP_EDGE_PX, start))}px`)
      setStyle(this.node, 'transform', 'none')
      return
    }
    setStyle(this.node, 'left', `${cssX + (flip ? -TOOLTIP_OFFSET_PX : TOOLTIP_OFFSET_PX)}px`)
    setStyle(this.node, 'transform', flip ? 'translateX(-100%)' : 'none')
  }

  private placeAbove(box: Box): void {
    setStyle(this.node, 'left', '0px')
    const size = { width: this.node.offsetWidth, height: this.node.offsetHeight }
    const at = anchorPlacement(box, size, this.viewport())
    this.node.dataset.anchor = 'element'
    setStyle(this.node, 'left', `${at.left}px`)
    setStyle(this.node, 'top', `${at.top}px`)
    setStyle(this.node, 'transform', 'none')
  }
}

/* `until` lets a layer that does not live as long as the page take its listeners along. */
export function createTipLayer(parent: HTMLElement, until?: AbortSignal): TipLayer {
  const node = element('div', 'tooltip')
  parent.append(node)
  const layer = new TipLayer(node)
  const listening = { signal: until }
  const clear = (): void => layer.clear()
  window.addEventListener('resize', clear, listening)
  window.addEventListener('blur', clear, listening)
  document.addEventListener('focusin', (event) => {
    if (event.target instanceof HTMLInputElement) {
      layer.clear()
    }
  }, listening)
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      layer.clear()
    }
  }, listening)
  return layer
}

export class BodyTooltip {
  private readonly layer: TipLayer

  constructor(layer: TipLayer) {
    this.layer = layer
  }

  /* `host`: the element the tip is about, when it has one; the tip hides when it leaves the screen. */
  show(text: string, cssX: number, cssY: number, host: Element | null = null): void {
    this.layer.show(this, text, { kind: 'point', x: cssX, y: cssY }, 'plain', host)
  }

  hide(): void {
    this.layer.hide(this)
  }
}

export function showElementTip(layer: TipLayer, el: HTMLElement): void {
  const text = el.dataset.tip
  if (!text) {
    return
  }
  const tone: TipTone = el.dataset.tipTone === 'warn' ? 'warn' : 'plain'
  layer.show(el, text, { kind: 'element', box: el.getBoundingClientRect() }, tone)
}

export function attachElementTip(layer: TipLayer, el: HTMLElement, onFocus = true): void {
  el.addEventListener('pointerenter', () => {
    showElementTip(layer, el)
  })
  el.addEventListener('pointerleave', () => {
    layer.hide(el)
  })
  if (!onFocus) {
    return
  }
  el.addEventListener('focus', () => {
    if (el.matches(':focus-visible')) {
      showElementTip(layer, el)
    }
  })
  el.addEventListener('blur', () => {
    layer.hide(el)
  })
}

export function refreshElementTip(layer: TipLayer, el: HTMLElement): void {
  if (!layer.owns(el)) {
    return
  }
  if (el.dataset.tip) {
    showElementTip(layer, el)
  } else {
    layer.hide(el)
  }
}

function setStyle(node: HTMLElement, property: 'left' | 'top' | 'transform', value: string): void {
  if (node.style[property] !== value) {
    node.style[property] = value
  }
}
