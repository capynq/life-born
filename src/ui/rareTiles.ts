import { element, setText } from './dom'
import { RARE_KIND_WORDS, type RareKind } from './rareKinds.constants'
import type { RarePicture } from './rarePicture'
import { RareTile, type RareTileView } from './rareTile'
import { RARE_TEXT } from './rareTile.constants'

/* The tile an arrow leads to from tile `k` of `count`, or null when it leaves the grid by its top or bottom. */
export function tileAfter(k: number, dx: number, dy: number, count: number, columns: number): number | null {
  if (dx !== 0) {
    return Math.max(0, Math.min(count - 1, k + dx))
  }
  const to = k + dy * columns
  if (to < 0) {
    return null
  }
  if (to < count) {
    return to
  }
  return Math.floor(k / columns) < Math.floor((count - 1) / columns) ? count - 1 : null
}

/* The finder's part for rare things (LB-144): one tile for each kind there is now, and in the heading what the one pointed at is, else the one the keys are on, else the one the player is at. */
export class RareTiles {
  readonly node: HTMLElement
  private readonly grid: HTMLElement
  private readonly said = element('span', 'rare-said')
  private readonly tiles = new Map<RareKind, RareTile>()
  private shown: RareTile[] = []
  private focus = -1
  private pointed: RareKind | null = null
  private visited: RareKind | null = null
  private turn = 0

  constructor(private readonly onPick: (kind: RareKind) => void) {
    this.node = element('section', 'rare-list')
    this.node.hidden = true
    this.grid = element('div', 'rare-grid')
    this.grid.setAttribute('role', 'listbox')
    this.grid.setAttribute('aria-label', RARE_TEXT.label)
    const head = element('div', 'rare-head')
    head.append(element('span', 'title', RARE_TEXT.title), this.said)
    this.node.append(head, this.grid)
  }

  get count(): number {
    return this.shown.length
  }

  update(views: readonly RareTileView[]): void {
    const before = this.shown
    const held = before[this.focus]
    this.shown = views.map((view) => {
      const tile = this.tileOf(view.kind)
      tile.update(view)
      return tile
    })
    if (this.shown.length !== before.length || this.shown.some((tile, k) => tile !== before[k])) {
      this.grid.replaceChildren(...this.shown.map((tile) => tile.button))
      this.node.hidden = this.shown.length === 0
      this.setFocus(held === undefined ? -1 : Math.min(this.shown.length - 1, Math.max(0, this.shown.indexOf(held))))
    }
    this.visited = views.find(({ at }) => at > 0)?.kind ?? null
    this.say()
  }

  /* One picture a frame, each in its turn; `draw` says whether that one is whole, and else it goes on with it. */
  paint(draw: (picture: RarePicture, kind: RareKind) => boolean): void {
    if (this.shown.length > 0) {
      this.turn %= this.shown.length
      const { picture, kind } = this.shown[this.turn]
      if (draw(picture, kind)) {
        this.turn++
      }
    }
  }

  /* The tile the keys are on, -1 for none. */
  setFocus(k: number): void {
    this.focus = k
    for (const tile of this.tiles.values()) {
      tile.button.classList.toggle('is-focus', tile === this.shown[k])
    }
    this.shown[k]?.button.scrollIntoView?.({ block: 'nearest' })
    this.say()
  }

  /* False when the arrow leaves the grid. */
  move(dx: number, dy: number): boolean {
    const to = tileAfter(this.focus, dx, dy, this.shown.length, this.columns())
    this.setFocus(to ?? -1)
    return to !== null
  }

  pickFocused(): void {
    const tile = this.shown[this.focus]
    if (tile !== undefined) {
      this.onPick(tile.kind)
    }
  }

  /* The picture of a kind, also before its tile is first shown. */
  pictureOf(kind: RareKind): RarePicture {
    return this.tileOf(kind).picture
  }

  private say(): void {
    const there = this.shown.find(({ kind }) => kind === this.pointed)?.kind ?? this.shown[this.focus]?.kind ?? this.visited
    setText(this.said, there === null ? '' : RARE_KIND_WORDS[there].tip)
  }

  /* As many as stand in the first row. */
  private columns(): number {
    const top = this.shown[0]?.button.offsetTop
    return Math.max(1, this.shown.filter(({ button }) => button.offsetTop === top).length)
  }

  private tileOf(kind: RareKind): RareTile {
    let tile = this.tiles.get(kind)
    if (tile === undefined) {
      tile = new RareTile(kind, this.onPick, (at) => {
        this.pointed = at
        this.say()
      })
      this.tiles.set(kind, tile)
    }
    return tile
  }
}
