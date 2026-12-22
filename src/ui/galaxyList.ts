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

export class GalaxyList implements FloatingPanel {
  readonly node: HTMLElement
  private readonly body: HTMLElement
  private readonly empty: HTMLElement
  private readonly nodes: RowNodes[] = []
  private readonly onPick: (uid: number) => void
  private open = false
  private focus = 0
  private shown: GalaxyRow[] = []
  private signature = ''

  constructor(parent: HTMLElement, onPick: (uid: number) => void) {
    this.onPick = onPick
    this.node = element('section', 'panel galaxy-list')
    this.node.hidden = true
    this.node.setAttribute('aria-label', 'Galaxies')
    const head = element('div', 'panel-head')
    head.append(element('span', 'title', 'Galaxies'), element('span', 'galaxy-list-note', 'by stars · click or ↑ ↓ Enter to fly there'), guideButton('finder'))
    this.body = element('div', 'galaxy-rows')
    this.body.setAttribute('role', 'listbox')
    this.empty = element('div', 'galaxy-list-note', 'No galaxies found yet')
    this.node.append(head, this.body, this.empty)
    parent.append(this.node)
  }

  get isOpen(): boolean {
    return this.open
  }

  toggle(): boolean {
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
    if (open) {
      window.addEventListener('keydown', this.onKey, true)
    } else {
      window.removeEventListener('keydown', this.onKey, true)
    }
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter') {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (event.key === 'Enter') {
      const row = this.shown[this.focus]
      if (row !== undefined) {
        this.pick(row.uid)
      }
      return
    }
    const count = this.shown.length
    if (count === 0) {
      return
    }
    const step = event.key === 'ArrowDown' ? 1 : -1
    this.moveFocus((this.focus + step + count) % count)
  }

  private pick(uid: number): void {
    this.close()
    this.onPick(uid)
  }

  private moveFocus(k: number): void {
    this.focus = k
    this.nodes.forEach((nodes, index) => {
      nodes.button.classList.toggle('is-focus', index === k && index < this.shown.length)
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
