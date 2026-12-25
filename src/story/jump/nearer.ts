import { clamp } from '../base/math'
import { Soft } from '../base/soft'
import { NEARER } from './jump.constants'

interface Cell {
  x: number
  y: number
}

/* The hold as the map has it at rest: the cell of her star, and from there, in cells, her own place and the star she fills for. */
export interface Goal {
  star: Cell
  ship: Cell
  to: Cell
  pointer: Cell
  w: number
  h: number
}

/* While she fills the view comes to her: she stands clear of the edges and larger, and the star she goes to stays in the picture as long as it fits. Let go, it goes back to where it was. For calm eyes it stays. */
export class Nearer {
  private readonly x = new Soft(0, NEARER.eager)
  private readonly y = new Soft(0, NEARER.eager)
  /* Both grow by powers: 0 as the map has them, 1 at the most. */
  private readonly sky = new Soft(0, NEARER.eager)
  private readonly her = new Soft(0, NEARER.eager)

  /* Where the pointer was when the star was last taken: at the beginning of the hold, or since. */
  private pointer: Cell | null = null
  private held = false

  constructor(private readonly calm: boolean) {}

  step(dt: number, goal: Goal | null): void {
    if (this.calm) {
      return
    }
    const { x, y, sky, her } = this
    this.pointer = goal !== null && !this.held ? goal.pointer : this.pointer
    this.held = goal !== null
    if (goal === null) {
      if (this.away) {
        for (const soft of [x, y, sky, her]) {
          soft.step(0, dt)
        }
      }
      if (Math.hypot(x.x, y.x) + her.x < NEARER.rest) {
        for (const soft of [x, y, sky, her]) {
          soft.put(0)
        }
      }
      return
    }
    const { star, ship, to, w, h } = goal
    const { most, edge, dash } = NEARER
    const wide = sideways(to.x, ship.x * most, w, edge)
    const high = sideways(to.y, ship.y * most, h, to.y > 0 ? dash : edge)
    const grows = clamp(Math.min(wide, high), 1, most)
    x.step(placeOf(star.x, ship.x, to.x * grows, { from: edge, to: w - edge, size: w }) - star.x, dt)
    y.step(placeOf(star.y, ship.y, to.y * grows, { from: edge, to: h - dash, size: h }) - star.y, dt)
    sky.step(Math.log(grows) / Math.log(most), dt)
    her.step(1, dt)
  }

  /* Whether the view is not where the map has it. */
  get away(): boolean {
    return this.her.x > 0
  }

  /* The view goes back under a pointer that rests: the star it was on is still the one meant, not what comes by. One that has gone elsewhere, be it during the hold, means what lies there. */
  stays(x: number, y: number): boolean {
    const { pointer } = this
    const rests = this.away && pointer !== null && Math.hypot(x - pointer.x, y - pointer.y) < NEARER.lets
    this.pointer = rests ? pointer : { x, y }
    return rests
  }

  /* How far her star has moved on the picture, in cells. */
  get by(): Cell {
    return { x: this.x.x, y: this.y.x }
  }

  /* How much larger the sky stands, and she. */
  get opens(): number {
    return NEARER.most ** this.sky.x
  }

  get grows(): number {
    return NEARER.most ** this.her.x
  }
}

/* How much larger the way to a star may grow until it leaves the picture, with her a third in from the far edge. */
function sideways(to: number, ship: number, size: number, edge: number): number {
  const room = size * (1 - NEARER.third) - edge + ship * Math.sign(to)
  return room / Math.max(1, Math.abs(to))
}

/* Where her star comes to, along one side of the picture: she in the middle third, as near as can be to where she was, and moved within it for the other star's sake. */
function placeOf(star: number, ship: number, to: number, { from, to: until, size }: { from: number; to: number; size: number }): number {
  const inner = (at: number): number => clamp(at, size * NEARER.third, size * (1 - NEARER.third))
  const off = ship * NEARER.most
  const at = inner(star + ship)
  const other = at - off + to
  return inner(at + clamp(other, from, until) - other) - off
}
