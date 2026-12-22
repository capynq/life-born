import { artBox, SPRITE_ART } from './artUnit'
import { EMBLEM_SMALL } from './civIcons'
import { element } from './dom'

/* Civilisation banners on the map (LB-124 map A): a DOM label per civ near its capital (emblem, name, stage icon, star count), and at system zoom a small label beside each capital, home and colony world. A civ in view whose capital is off screen gets its banner at the screen's edge with an arrow toward the capital; a click on it jumps there. Banners never pile up: `placeBanners` takes them biggest first and drops any that would cover one already placed, a galaxy name or a planet's name. Nodes are pooled and written only when their content changes. */

export interface BannerItem {
  key: string
  /* The civ a click on an edge banner jumps to (-1 for none). */
  civ: number
  /* The direction to an off-screen capital (radians, screen axes), NaN for a banner at its anchor. */
  edge: number
  x: number
  y: number
  name: string
  hue: string
  emblem: string
  icon: string
  count: string
  warn: boolean
  ended: boolean
  /* Bigger civs first; also sets the font step. */
  size: number
  small: boolean
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/* A banner's box at UI scale 1 for the declutter: its pictures at the HUD's unit (emblem, stage icon, gaps and padding: PAD_PX) beside its words, one row of the unit's sprites tall. */
const CHAR_PX = 7.4
const PAD_PX = 60
const HEIGHT_PX = 22
const SMALL_HEIGHT_PX = 22
const LIFT_PX = 16
const GAP_PX = 2

export function bannerBox(item: BannerItem): Box {
  const w = PAD_PX + item.name.length * CHAR_PX + item.count.length * CHAR_PX * 0.8
  const h = item.small ? SMALL_HEIGHT_PX : HEIGHT_PX
  return { x: item.x - w / 2, y: item.y - LIFT_PX - h, w, h }
}

const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w + GAP_PX && b.x < a.x + a.w + GAP_PX && a.y < b.y + b.h + GAP_PX && b.y < a.y + a.h + GAP_PX

/* An edge banner's spots: centred on its anchor and pulled inside the screen, then slid along the edge a step at a time. */
function edgeSpots(item: BannerItem, width: number, height: number): Box[] {
  const base = bannerBox(item)
  const w = base.w
  const h = base.h
  const x = Math.max(0, Math.min(width - w, item.x - w / 2))
  const y = Math.max(0, Math.min(height - h, item.y - h / 2))
  const along = Math.abs(Math.cos(item.edge)) > Math.abs(Math.sin(item.edge)) ? { x: 0, y: h + GAP_PX * 2 } : { x: w + GAP_PX * 2, y: 0 }
  const out: Box[] = [{ x, y, w, h }]
  for (let k = 1; k <= 3; k++) {
    for (const sign of [1, -1]) {
      out.push({ x: Math.max(0, Math.min(width - w, x + sign * k * along.x)), y: Math.max(0, Math.min(height - h, y + sign * k * along.y)), w, h })
    }
  }
  return out
}

/* Greedy declutter: items biggest first; each takes the first free spot of above, below, right, left, then a row further above or below its anchor (an edge banner: along the edge), else is dropped. A free spot that also keeps off `rather` comes first. At most `max` show. Returns the placed items with their boxes. */
export function placeBanners(items: readonly BannerItem[], avoid: readonly Box[], width: number, height: number, max: number, rather: readonly Box[] = []): { item: BannerItem; box: Box }[] {
  const order = [...items].sort((a, b) => b.size - a.size || (a.key < b.key ? -1 : 1))
  const placed: { item: BannerItem; box: Box }[] = []
  for (const item of order) {
    if (placed.length >= max) {
      break
    }
    const above = bannerBox(item)
    const below = { ...above, y: item.y + LIFT_PX * 0.6 }
    const step = above.h + GAP_PX * 2
    const right = { ...above, x: item.x + LIFT_PX * 0.6, y: item.y - above.h / 2 }
    const left = { ...right, x: item.x - LIFT_PX * 0.6 - above.w }
    const spots = Number.isNaN(item.edge) ? [above, below, right, left, { ...above, y: above.y - step }, { ...below, y: below.y + step }] : edgeSpots(item, width, height)
    const free = spots.filter((box) => box.x >= 0 && box.y >= 0 && box.x + box.w <= width && box.y + box.h <= height && !placed.some((p) => overlaps(p.box, box)) && !avoid.some((a) => overlaps(a, box)))
    const box = free.find((spot) => !rather.some((r) => overlaps(r, spot))) ?? free[0]
    if (box !== undefined) {
      placed.push({ item, box })
    }
  }
  return placed
}

interface Node {
  root: HTMLDivElement
  arrow: HTMLSpanElement
  emblem: HTMLSpanElement
  name: HTMLSpanElement
  icon: HTMLSpanElement
  count: HTMLSpanElement
  sig: string
  pos: string
}

export class CivBanners {
  private readonly layer: HTMLDivElement
  private readonly nodes: Node[] = []

  constructor(parent: HTMLElement, pick: (civ: number) => void = () => {}) {
    this.layer = element('div', 'civ-banners')
    parent.append(this.layer)
    this.layer.addEventListener('click', (event) => {
      const root = (event.target as HTMLElement | null)?.closest<HTMLElement>('.civ-banner.is-edge')
      const civ = Number(root?.dataset.civ ?? Number.NaN)
      if (Number.isFinite(civ)) {
        event.stopPropagation()
        pick(civ)
      }
    })
  }

  private node(k: number): Node {
    let n = this.nodes[k]
    if (n === undefined) {
      const root = element('div', 'civ-banner')
      const arrow = element('span', 'civ-arrow')
      const emblem = element('span', 'civ-emblem')
      artBox(emblem, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
      const name = element('span', 'civ-banner-name')
      const icon = element('span', 'civ-icon')
      artBox(icon, SPRITE_ART)
      const count = element('span', 'civ-banner-count')
      arrow.hidden = true
      root.append(arrow, emblem, name, icon, count)
      this.layer.append(root)
      n = { root, arrow, emblem, name, icon, count, sig: '', pos: '' }
      this.nodes.push(n)
    }
    return n
  }

  render(placed: readonly { item: BannerItem; box: Box }[]): void {
    for (let k = 0; k < placed.length; k++) {
      const { item, box } = placed[k]
      const n = this.node(k)
      const edge = !Number.isNaN(item.edge)
      const sig = `${item.key}|${item.name}|${item.hue}|${item.emblem}|${item.icon}|${item.count}|${item.warn ? 1 : 0}|${item.ended ? 1 : 0}|${item.small ? 1 : 0}|${edge ? Math.round(item.edge * 16) : 'n'}`
      if (sig !== n.sig) {
        n.sig = sig
        n.root.className = `civ-banner${item.small ? ' is-small' : ''}${item.warn ? ' is-warn' : ''}${item.ended ? ' is-ended' : ''}${edge ? ' is-edge' : ''}`
        n.root.dataset.civ = String(item.civ)
        n.arrow.hidden = !edge
        n.arrow.style.transform = edge ? `rotate(${Math.round((item.edge * 180) / Math.PI)}deg)` : ''
        n.root.style.setProperty('--civ-hue', item.hue)
        n.emblem.style.backgroundImage = item.emblem === '' ? '' : `url(${item.emblem})`
        n.name.textContent = item.name
        n.icon.style.backgroundImage = item.icon === '' ? '' : `url(${item.icon})`
        n.icon.hidden = item.icon === ''
        n.count.textContent = item.count
      }
      const pos = `${Math.round(box.x)},${Math.round(box.y)}`
      if (pos !== n.pos) {
        n.pos = pos
        n.root.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`
      }
      n.root.hidden = false
    }
    for (let k = placed.length; k < this.nodes.length; k++) {
      if (!this.nodes[k].root.hidden) {
        this.nodes[k].root.hidden = true
      }
    }
  }
}
