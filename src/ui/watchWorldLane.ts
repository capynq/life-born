import { artBox, SPRITE_ART } from './artUnit'
import { element } from './dom'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* The life line's home world row (LB-124 W4b): under the stage blocks, the home world's own chronicle (wars, unions, breakaways, collapses, plague, famine, the first city, a moved capital, one government) as small pictures at their years, already thinned so none covers another. Hover or focus names the event, its countries or towns and when; a click looks back at the world as it stood then. A war being fought now is a small beating mark in its two colours; its click turns the globe to it (LB-133). Shown only while the civ watched lives on the world the page watches. */
export interface LaneIcon {
  key: string
  icon: string
  tip: string
  left: number
  rank: number
  /* A war being fought now (LB-133): drawn as a small beating mark in its two countries' colours instead of a picture. */
  pair?: readonly [string, string]
}

interface IconNode {
  button: HTMLButtonElement
  sig: string
}

export class WorldLane {
  readonly node: HTMLDivElement
  private readonly icons = new Map<string, IconNode>()
  private shown = false

  constructor(
    private readonly tips: TipLayer,
    private readonly pick: (key: string, at: HTMLElement) => void,
  ) {
    this.node = element('div', 'watch-world')
    this.node.setAttribute('role', 'list')
    this.node.setAttribute('aria-label', 'What happened on their home world')
    this.node.hidden = true
  }

  /* Whether the lane is shown: the strip makes room for it. */
  get open(): boolean {
    return this.shown
  }

  render(icons: readonly LaneIcon[] | null): void {
    this.shown = icons !== null
    this.node.hidden = icons === null
    const live = new Set<string>()
    for (const icon of icons ?? []) {
      live.add(icon.key)
      let node = this.icons.get(icon.key)
      if (node === undefined) {
        node = this.make(icon.key, icon.pair !== undefined)
        this.icons.set(icon.key, node)
      }
      const sig = `${icon.icon}|${icon.tip}|${icon.left.toFixed(4)}|${icon.rank}|${icon.pair?.join(',') ?? ''}`
      if (sig !== node.sig) {
        node.sig = sig
        const b = node.button
        const pic = b.firstElementChild as HTMLElement
        if (icon.pair !== undefined) {
          pic.style.setProperty('--war-a', icon.pair[0])
          pic.style.setProperty('--war-b', icon.pair[1])
        } else {
          pic.style.backgroundImage = `url(${icon.icon})`
        }
        b.style.setProperty('--at', icon.left.toFixed(4))
        b.dataset.rank = String(icon.rank)
        b.dataset.tip = icon.tip
        b.setAttribute('aria-label', icon.tip)
        refreshElementTip(this.tips, b)
      }
    }
    for (const [key, node] of this.icons) {
      if (!live.has(key)) {
        node.button.remove()
        this.icons.delete(key)
      }
    }
  }

  private make(key: string, war: boolean): IconNode {
    const button = element('button', war ? 'watch-world-war' : 'watch-world-icon')
    button.type = 'button'
    button.setAttribute('role', 'listitem')
    const pic = element('span', war ? 'watch-world-war-pair' : 'civ-icon')
    if (!war) {
      artBox(pic, SPRITE_ART)
    }
    button.append(pic)
    attachElementTip(this.tips, button)
    button.addEventListener('click', () => this.pick(key, button))
    this.node.append(button)
    return { button, sig: '' }
  }
}
