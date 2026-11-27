import { artBox } from './artUnit'
import { EMBLEM_SMALL } from './civIcons'
import { element } from './dom'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* The share bar (LB-124): who holds a galaxy, at a glance. One segment per civilisation in its hue and texture, as wide as its share of the galaxy's settled stars, its emblem on it when there is room; the stars nobody holds close the bar as a dim rest. Segments are kept per civ and only their widths change, so the bar eases as shares move and never reorders. Hover or focus names the civ and its count; a click picks it. */

export interface ShareSegment {
  civ: number
  count: number
  hue: string
  pattern: number
  emblem: string
  tip: string
}

export interface ShareView {
  segments: ShareSegment[]
  rest: number
  restTip: string
}

interface SegNode {
  button: HTMLButtonElement
  emblem: HTMLSpanElement
  sig: string
}

export class ShareBar {
  readonly root: HTMLDivElement
  private readonly rest: HTMLSpanElement
  private readonly nodes = new Map<number, SegNode>()
  private tips: TipLayer | null
  private order = ''

  constructor(
    className: string,
    tips: TipLayer | null,
    private readonly pick: (civ: number) => void,
  ) {
    this.tips = tips
    this.root = element('div', `share-bar ${className}`)
    this.root.setAttribute('role', 'list')
    this.root.setAttribute('aria-label', 'Who holds this galaxy')
    this.root.hidden = true
    this.rest = element('span', 'share-rest')
    this.rest.setAttribute('role', 'listitem')
    this.rest.tabIndex = 0
    this.root.append(this.rest)
    this.attach(this.rest)
  }

  /* The tip layer, once the page has one (the map's bar is built before it). */
  setTips(tips: TipLayer): void {
    if (this.tips === null) {
      this.tips = tips
      this.attach(this.rest)
      for (const node of this.nodes.values()) {
        this.attach(node.button)
      }
    }
  }

  private attach(el: HTMLElement): void {
    if (this.tips !== null) {
      attachElementTip(this.tips, el)
    }
  }

  render(view: ShareView | null): void {
    if (view === null) {
      if (!this.root.hidden) {
        this.root.hidden = true
      }
      return
    }
    this.root.hidden = false
    const live = new Set<number>()
    const total = view.segments.reduce((sum, s) => sum + s.count, 0) + Math.max(0, view.rest) || 1
    this.root.style.setProperty('--n', String(view.segments.length + (view.rest > 0 ? 1 : 0)))
    for (const s of view.segments) {
      live.add(s.civ)
      const node = this.nodes.get(s.civ) ?? this.make(s.civ)
      const sig = `${s.count}|${total}|${s.hue}|${s.pattern}|${s.emblem}|${s.tip}`
      if (sig !== node.sig) {
        node.sig = sig
        node.button.style.setProperty('--w', (s.count / total).toFixed(4))
        node.button.style.setProperty('--civ-hue', s.hue)
        node.button.className = `share-seg share-pat-${s.pattern}`
        node.emblem.hidden = s.emblem === ''
        node.emblem.style.backgroundImage = s.emblem === '' ? '' : `url(${s.emblem})`
        node.button.dataset.tip = s.tip
        node.button.setAttribute('aria-label', s.tip)
        if (this.tips !== null) {
          refreshElementTip(this.tips, node.button)
        }
      }
    }
    for (const [civ, node] of this.nodes) {
      if (!live.has(civ)) {
        node.button.remove()
        this.nodes.delete(civ)
      }
    }
    const order = view.segments.map((s) => s.civ).join(',')
    if (order !== this.order) {
      this.order = order
      for (const s of view.segments) {
        const node = this.nodes.get(s.civ)
        if (node !== undefined) {
          this.root.insertBefore(node.button, this.rest)
        }
      }
    }
    this.rest.style.setProperty('--w', (Math.max(0, view.rest) / total).toFixed(4))
    this.rest.hidden = view.rest <= 0
    if (this.rest.dataset.tip !== view.restTip) {
      this.rest.dataset.tip = view.restTip
      this.rest.setAttribute('aria-label', view.restTip)
    }
  }

  private make(civ: number): SegNode {
    const button = element('button', 'share-seg')
    button.type = 'button'
    button.setAttribute('role', 'listitem')
    const emblem = element('span', 'civ-emblem share-emblem')
    artBox(emblem, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
    button.append(emblem)
    button.addEventListener('click', () => this.pick(civ))
    this.attach(button)
    const node = { button, emblem, sig: '' }
    this.nodes.set(civ, node)
    return node
  }
}
