import type { Galaxy } from '../galaxies/tracker'
import { morphWord, type Morphology } from '../galaxies/morphology'
import type { GalaxyModel } from '../render/galaxyPicture'
import { formatCount } from './describe'
import { capitalise } from './sentence'
import { element, setText } from './dom'
import { SMALL_ART } from './artUnit'
import { GalaxyPortrait } from './galaxyPortrait'
import type { FloatingPanel } from './panels'
import { guideButton } from './guideButton'
import type { RareStep } from './rareStep'
import type { RareTiles } from './rareTiles'

export const GALAXY_LIST_REFRESH_MS = 500

export interface GalaxyRow {
  uid: number
  name: string
  type: string
  stars: number
  here: boolean
  nearest: boolean
}

/* The marked row is the galaxy of the selection ("you are here", as the crumb says); with nothing selected it is the galaxy nearest the view centre, labelled as that. */
export function galaxyRows(galaxies: readonly Galaxy[], markedUid: number | null, nearest = false, recordStars: (uid: number) => number | undefined = () => undefined, morphOf: (g: Galaxy) => Morphology = (g) => g.morph): GalaxyRow[] {
  return galaxies
    .filter((g) => g.established !== false)
    .map((g) => ({ uid: g.uid, name: g.name, type: capitalise(morphWord(morphOf(g))), stars: recordStars(g.uid) ?? g.stars, here: !nearest && g.uid === markedUid, nearest: nearest && g.uid === markedUid }))
    .sort((a, b) => b.stars - a.stars || a.uid - b.uid)
}

interface RowNodes {
  button: HTMLButtonElement
  picture: GalaxyPortrait
  name: HTMLSpanElement
  type: HTMLSpanElement
  stars: HTMLSpanElement
  here: HTMLSpanElement
}

/* The part for rare things under the rows, and the bar the whole panel folds to while the player steps through one kind of them. */
export interface RarePart {
  tiles: RareTiles
  bar: RareStep
}

export class GalaxyList implements FloatingPanel {
  readonly node: HTMLElement
  private readonly body: HTMLElement
  private readonly empty: HTMLElement
  private readonly nodes: RowNodes[] = []
  private readonly onPick: (uid: number) => void
  private readonly rare: RarePart | undefined
  private open = false
  private bar = false
  /* The arrows are on the tiles. */
  private onTiles = false
  private focus = 0
  private shown: GalaxyRow[] = []
  private signature = ''

  constructor(parent: HTMLElement, onPick: (uid: number) => void, rare?: RarePart) {
    this.onPick = onPick
    this.rare = rare
    this.node = element('section', 'panel galaxy-list')
    this.node.hidden = true
    this.node.setAttribute('aria-label', 'Galaxies')
    const head = element('div', 'panel-head')
    head.append(element('span', 'title', 'Galaxies'), element('span', 'galaxy-list-note', 'by stars · click or ↑ ↓ Enter to fly there'), guideButton('finder'))
    this.body = element('div', 'galaxy-rows')
    this.body.setAttribute('role', 'listbox')
    this.empty = element('div', 'galaxy-list-note', 'No galaxies found yet')
    this.node.append(head, this.body, this.empty)
    if (rare !== undefined) {
      this.node.append(rare.tiles.node, rare.bar.node)
    }
    parent.append(this.node)
  }

  get isOpen(): boolean {
    return this.open
  }

  get folded(): boolean {
    return this.open && this.bar
  }

  /* To the bar for stepping, or back to the whole list. The bar is up while the player plays on, so it takes no key from the page. */
  fold(bar: boolean): void {
    this.bar = bar
    if (this.open && !bar) {
      window.addEventListener('keydown', this.onKey, true)
    } else {
      window.removeEventListener('keydown', this.onKey, true)
    }
    this.node.classList.toggle('is-folded', bar)
    if (this.rare !== undefined) {
      this.rare.bar.node.hidden = !bar
    }
  }

  /* From the bar back to the whole list first. */
  toggle(): boolean {
    if (this.folded) {
      this.fold(false)
      return true
    }
    this.setOpen(!this.open)
    return this.open
  }

  close(): void {
    this.setOpen(false)
  }

  update(rows: readonly GalaxyRow[]): void {
    if (!this.open) {
      return
    }
    const signature = rows.map((r) => `${r.uid}:${r.stars}:${r.type}:${r.here ? 1 : r.nearest ? 2 : 0}`).join(',')
    if (signature === this.signature) {
      return
    }
    this.signature = signature
    this.shown = [...rows]
    this.empty.hidden = rows.length > 0
    rows.forEach((row, k) => {
      const nodes = this.nodeAt(k)
      nodes.button.dataset.uid = String(row.uid)
      setText(nodes.name, row.name)
      setText(nodes.type, row.type)
      setText(nodes.stars, `${formatCount(row.stars)} ${row.stars === 1 ? 'star' : 'stars'}`)
      setText(nodes.here, row.here ? 'you are here' : row.nearest ? 'nearest to view' : '')
      nodes.button.style.display = ''
    })
    for (let k = rows.length; k < this.nodes.length; k++) {
      this.nodes[k].button.style.display = 'none'
    }
    this.moveFocus(Math.min(this.focus, Math.max(rows.length - 1, 0)))
  }

  /* The rows' pictures, each frame: every galaxy as the map paints it. */
  paint(modelOf: (uid: number) => GalaxyModel | null): void {
    this.shown.forEach((row, k) => this.nodes[k].picture.show(modelOf(row.uid)))
  }

  private setOpen(open: boolean): void {
    if (open === this.open) {
      return
    }
    this.open = open
    this.node.hidden = !open
    this.signature = ''
    this.fold(false)
    this.useTiles(false)
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (this.keyed(event.key)) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  /* Whether the key was the panel's. */
  private keyed(key: string): boolean {
    if (key === 'Enter') {
      const row = this.shown[this.focus]
      if (this.onTiles) {
        this.rare?.tiles.pickFocused()
      } else if (row !== undefined) {
        this.pick(row.uid)
      }
      return true
    }
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      this.step(key === 'ArrowDown' ? 1 : -1)
      return true
    }
    if (this.onTiles && (key === 'ArrowLeft' || key === 'ArrowRight')) {
      this.rare?.tiles.move(key === 'ArrowRight' ? 1 : -1, 0)
      return true
    }
    return false
  }

  /* Down past the last galaxy to the tiles, and round. */
  private step(way: 1 | -1): void {
    const count = this.shown.length
    if (this.onTiles) {
      if (this.rare?.tiles.move(0, way) !== true) {
        this.useTiles(false)
        this.moveFocus(way > 0 ? 0 : Math.max(0, count - 1))
      }
      return
    }
    const to = this.focus + way
    const tiles = this.rare?.tiles.count ?? 0
    if (tiles > 0 && (to < 0 || to >= count)) {
      this.useTiles(true)
      this.rare?.tiles.setFocus(way > 0 ? 0 : tiles - 1)
    } else if (count > 0) {
      this.moveFocus((to + count) % count)
    }
  }

  private useTiles(on: boolean): void {
    this.onTiles = on
    this.nodes.forEach(({ button }, k) => button.classList.toggle('is-focus', !on && k === this.focus && k < this.shown.length))
    if (!on) {
      this.rare?.tiles.setFocus(-1)
    }
  }

  private pick(uid: number): void {
    this.close()
    this.onPick(uid)
  }

  private moveFocus(k: number): void {
    this.focus = k
    this.nodes.forEach((nodes, index) => {
      nodes.button.classList.toggle('is-focus', !this.onTiles && index === k && index < this.shown.length)
    })
    const focused = this.nodes[k]?.button
    if (focused !== undefined && this.shown.length > 0 && typeof focused.scrollIntoView === 'function') {
      focused.scrollIntoView({ block: 'nearest' })
    }
  }

  private nodeAt(k: number): RowNodes {
    if (this.nodes.length > k) {
      return this.nodes[k]
    }
    const button = element('button', 'galaxy-row')
    button.type = 'button'
    button.tabIndex = -1
    button.setAttribute('role', 'option')
    const picture = new GalaxyPortrait(SMALL_ART, 'galaxy-row-picture', '', true)
    picture.canvas.setAttribute('aria-hidden', 'true')
    const name = element('span', 'galaxy-row-name')
    const type = element('span', 'galaxy-row-type')
    const stars = element('span', 'galaxy-row-stars')
    const here = element('span', 'galaxy-row-here')
    button.append(picture.canvas, name, type, stars, here)
    button.addEventListener('click', () => {
      this.pick(Number(button.dataset.uid))
    })
    this.body.append(button)
    const nodes: RowNodes = { button, picture, name, type, stars, here }
    this.nodes.push(nodes)
    return nodes
  }
}
