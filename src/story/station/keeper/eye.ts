import { Beam } from '../look/lights'
import { inBox, type Box, type Plan, type Spot } from '../plans/plan'
import type { Space } from './house/space'
import { EYE, ON_HIM } from './keeper.constants'

const { floor } = Math
const FAR = EYE.r * EYE.r
const QUARTER = Math.PI / 2
/* Round about the lamp itself all is lit, so far. */
const NEAR = Math.ceil(EYE.near) + 1

/* All it sees by: the light of its lamp. A place is seen where that falls and nowhere else, and the picture asks the same question. */
export class Eye {
  private readonly beam = new Beam(EYE)
  readonly at: Spot = { x: 0, y: 0 }
  /* The part of the room its light can fall on just now. */
  readonly span: Box = { x0: 0, x1: 0, y0: 0, y1: 0 }
  /* Out for a while it sees nothing. */
  dark = false
  /* Where in the rooms its light can be at all, and how many doorways that was asked with: one may be opened. */
  private readonly free: Uint8Array
  private ways = -1

  constructor(private readonly plan: Pick<Plan, 'doors'>, /* The rooms as they are asked for, cell by cell. */ readonly box: Space) {
    this.free = new Uint8Array(box.wide * (box.y1 - box.y0))
  }

  /* No light goes into a doorway that leads out of its rooms: who stands there is not seen. */
  private readonly stops = (x: number, y: number): boolean => {
    const { x0, x1, y0, y1 } = this.box
    return x < x0 || x >= x1 || y < y0 || y >= y1 || this.free[(floor(y) - y0) * (x1 - x0) + floor(x) - x0] === 0
  }

  private measures(): void {
    const { box: { x0, y0, wide, has, through }, free, plan } = this
    const doors = plan.doors.filter((d) => !through.includes(d))
    for (let o = 0; o < free.length; o++) {
      const [x, y] = [x0 + (o % wide), y0 + floor(o / wide)]
      free[o] = has(x, y) && !doors.some((d) => inBox(d, x, y)) ? 1 : 0
    }
    this.ways = plan.doors.length
    this.beam.forget()
  }

  /* The lamp is there and looks along `way`. */
  looks(at: Spot, way: number): void {
    if (this.ways !== this.plan.doors.length) {
      this.measures()
    }
    this.at.x = floor(at.x)
    this.at.y = floor(at.y)
    this.beam.cast(this.at.x, this.at.y, this.stops)
    this.beam.toward(way)
    this.spans(way)
  }

  /* No cell outside of this is lit: the cone's own corners, and straight ways it goes over. */
  private spans(way: number): void {
    const { span, at: { x, y }, box: room } = this
    const wide = EYE.half + EYE.soft
    let [x0, x1, y0, y1] = [0, 0, 0, 0]
    const by = (a: number): void => {
      const [dx, dy] = [Math.cos(a) * EYE.r, Math.sin(a) * EYE.r]
      x0 = Math.min(x0, dx)
      x1 = Math.max(x1, dx)
      y0 = Math.min(y0, dy)
      y1 = Math.max(y1, dy)
    }
    by(way - wide)
    by(way + wide)
    for (let q = Math.ceil((way - wide) / QUARTER); q * QUARTER < way + wide; q++) {
      by(q * QUARTER)
    }
    span.x0 = Math.max(room.x0, floor(x + x0) - NEAR)
    span.x1 = Math.min(room.x1, Math.ceil(x + x1) + NEAR)
    span.y0 = Math.max(room.y0, floor(y + y0) - NEAR)
    span.y1 = Math.min(room.y1, Math.ceil(y + y1) + NEAR)
  }

  /* Whether its light falls on a cell. */
  readonly lit = (x: number, y: number): boolean => {
    const cx = floor(x)
    const cy = floor(y)
    const dx = cx - this.at.x
    const dy = cy - this.at.y
    const d2 = dx * dx + dy * dy
    return !this.dark && d2 <= FAR && !this.stops(cx, cy) && this.beam.share(dx, dy, Math.sqrt(d2)) >= EYE.least && this.box.open(this.at.x, this.at.y, cx, cy)
  }

  /* Whether enough of him is in it. */
  sees({ x, y }: Spot, points: readonly (readonly [number, number])[] = ON_HIM): boolean {
    let n = 0
    for (const [dx, dy] of points) {
      n += this.lit(x + dx, y + dy) ? 1 : 0
    }
    return n >= EYE.points
  }
}

