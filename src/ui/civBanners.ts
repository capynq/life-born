import { element } from './dom'

/* Civilisation banners on the map (LB-124 map A): a DOM label per civ near its capital (emblem, name, stage icon, star count), and at system zoom a small label beside each capital, home and colony world. Banners never pile up: `placeBanners` takes them biggest first and drops any that would cover one already placed or a galaxy name. Nodes are pooled and written only when their content changes. */

export interface BannerItem {
  key: string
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

const CHAR_PX = 7.4
const PAD_PX = 44
const HEIGHT_PX = 20
const SMALL_HEIGHT_PX = 17
const LIFT_PX = 16
const GAP_PX = 2

export function bannerBox(item: BannerItem): Box {
  const w = PAD_PX + item.name.length * CHAR_PX + item.count.length * CHAR_PX * 0.8
  const h = item.small ? SMALL_HEIGHT_PX : HEIGHT_PX
  return { x: item.x - w / 2, y: item.y - LIFT_PX - h, w, h }
}

const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w + GAP_PX && b.x < a.x + a.w + GAP_PX && a.y < b.y + b.h + GAP_PX && b.y < a.y + a.h + GAP_PX

/* Greedy declutter: items biggest first; each takes the first free spot of above, below, right, left, then a row further above or below its anchor, else is dropped. At most `max` show. Returns the placed items with their boxes. */
export function placeBanners(items: readonly BannerItem[], avoid: readonly Box[], width: number, height: number, max: number): { item: BannerItem; box: Box }[] {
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
    for (const box of [above, below, right, left, { ...above, y: above.y - step }, { ...below, y: below.y + step }]) {
      const inside = box.x >= 0 && box.y >= 0 && box.x + box.w <= width && box.y + box.h <= height
      if (inside && !placed.some((p) => overlaps(p.box, box)) && !avoid.some((a) => overlaps(a, box))) {
        placed.push({ item, box })
        break
      }
    }
  }
  return placed
}

interface Node {
  root: HTMLDivElement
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

  constructor(parent: HTMLElement) {
    this.layer = element('div', 'civ-banners')
    parent.append(this.layer)
  }

  private node(k: number): Node {
    let n = this.nodes[k]
    if (n === undefined) {
      const root = element('div', 'civ-banner')
      const emblem = element('span', 'civ-emblem')
      const name = element('span', 'civ-banner-name')
      const icon = element('span', 'civ-icon')
      const count = element('span', 'civ-banner-count')
      root.append(emblem, name, icon, count)
      this.layer.append(root)
      n = { root, emblem, name, icon, count, sig: '', pos: '' }
      this.nodes.push(n)
    }
    return n
  }

  render(placed: readonly { item: BannerItem; box: Box }[]): void {
    for (let k = 0; k < placed.length; k++) {
      const { item, box } = placed[k]
      const n = this.node(k)
      const sig = `${item.key}|${item.name}|${item.hue}|${item.icon}|${item.count}|${item.warn ? 1 : 0}|${item.ended ? 1 : 0}|${item.small ? 1 : 0}`
      if (sig !== n.sig) {
        n.sig = sig
        n.root.className = `civ-banner${item.small ? ' is-small' : ''}${item.warn ? ' is-warn' : ''}${item.ended ? ' is-ended' : ''}`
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
