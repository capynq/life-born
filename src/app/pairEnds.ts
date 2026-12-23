import { nearImage } from '../render/period'
import type { Ghost, Stray } from '../render/strays'
import { PAIR_STEP_MOST_S } from '../render/pairMotion.constants'
import type { Point } from '../render/planetGeometry'
import type { OwnView } from './pairBook'
import { PART_S } from './pairBook.constants'

/* What sets out where a pair was drawn, in world places: the body itself, the middle of its worlds' paths, and stars it takes in. Whatever is not given starts at the body. */
export interface Setting {
  star?: Point | undefined
  middle?: Point | undefined
  ghosts?: readonly Ghost[] | undefined
}

interface Parting {
  id: number
  star: Point | undefined
  middle: Point | undefined
  ghosts: Ghost[]
  /* Its places are from the body, no longer in the world. */
  placed: boolean
  spent: number
}

const smooth = (t: number): number => t * t * (3 - 2 * t)

/* The end of every pair on screen (LB-137): the sim sets what is left of one down on its common centre at once, and here it glides there from where it was drawn, its worlds apart from the star. Stepped by PairBook ahead of all that reads the view. */
export class PairEnds {
  private partings: Parting[] = []
  private ends: { x: number; y: number; ghosts: Ghost[]; spent: number }[] = []
  readonly strays = new Map<number, Stray>()
  readonly gone: Ghost[] = []

  /* A dead star's ghosts are given at their world places (`dx`, `dy`). */
  leave(id: number, { star, middle, ghosts = [] }: Setting): void {
    if (star !== undefined || middle !== undefined || ghosts.length > 0) {
      this.partings.push({ id, star: star && { ...star }, middle: middle && { ...middle }, ghosts: ghosts.map((g) => ({ ...g })), placed: false, spent: 0 })
    }
  }

  /* Nothing is left of these stars: they fall together at a place in the world. */
  vanish(x: number, y: number, ghosts: readonly Ghost[], period: number): void {
    if (ghosts.length > 0) {
      const [cx, cy] = [nearImage(x, ghosts[0].dx, period), nearImage(y, ghosts[0].dy, period)]
      this.ends.push({ x: cx, y: cy, ghosts: ghosts.map((g) => ({ ...g, dx: nearImage(g.dx, cx, period) - cx, dy: nearImage(g.dy, cy, period) - cy })), spent: 0 })
    }
  }

  private stepGone(step: number, still: boolean): void {
    this.gone.length = 0
    if (this.ends.length === 0) {
      return
    }
    this.ends = this.ends.filter((e) => {
      const left = 1 - smooth(e.spent / PART_S)
      this.gone.push(...e.ghosts.map((g) => ({ ...g, disc: g.disc * left, dx: e.x + g.dx * left, dy: e.y + g.dy * left })))
      e.spent += step
      return !still && e.spent < PART_S
    })
  }

  /* While the clock stands all stand, as every pair does; with reduced motion they are there at once. */
  step(view: OwnView, wall: number, moving: boolean, still: boolean, period: number): void {
    const step = moving ? Math.min(PAIR_STEP_MOST_S, Math.max(0, wall)) : 0
    this.strays.clear()
    this.stepGone(step, still)
    if (this.partings.length === 0) {
      return
    }
    const { id } = view
    const at = new Map<number, number>()
    for (let i = 0; i < view.count && id !== undefined; i++) {
      if (!((view.pairStage?.[i] ?? 0) > 0) && this.partings.some((p) => p.id === id[i])) {
        at.set(id[i], i)
      }
    }
    this.partings = this.partings.filter((p) => {
      const i = at.get(p.id)
      if (i === undefined || still) {
        return false
      }
      if (p.placed) {
        p.spent += step
      } else {
        this.place(p, view, i, period)
      }
      return p.spent < PART_S
    })
    for (const p of this.partings) {
      this.show(p, view, at.get(p.id) ?? 0)
    }
  }

  private place(p: Parting, view: OwnView, i: number, period: number): void {
    const [x, y] = [view.x[i], view.y[i]]
    for (const at of [p.star, p.middle]) {
      if (at !== undefined) {
        at.x = nearImage(at.x, x, period) - x
        at.y = nearImage(at.y, y, period) - y
      }
    }
    for (const g of p.ghosts) {
      g.dx = nearImage(g.dx, x, period) - x
      g.dy = nearImage(g.dy, y, period) - y
    }
    p.placed = true
  }

  private show({ id, star, middle, ghosts, spent }: Parting, view: OwnView, i: number): void {
    const left = 1 - smooth(spent / PART_S)
    const [mx, my] = [middle?.x ?? 0, middle?.y ?? 0]
    const stray = this.strays.get(id) ?? { dx: 0, dy: 0, ghosts: [] }
    view.x[i] += mx * left
    view.y[i] += my * left
    stray.dx += ((star?.x ?? 0) - mx) * left
    stray.dy += ((star?.y ?? 0) - my) * left
    for (const g of ghosts) {
      stray.ghosts.push({ ...g, disc: g.lost === true ? g.disc * left : g.disc, dx: (g.dx - mx) * left, dy: (g.dy - my) * left })
    }
    this.strays.set(id, stray)
  }
}
