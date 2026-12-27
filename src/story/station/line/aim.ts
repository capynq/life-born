import { TAU } from '../../base/math'
import { met } from '../../line/wrap'
import type { StuckDoor } from '../faults/door'
import type { Lies, Lying } from '../loads/lying'
import type { Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import { gone } from '../walk/body'
import { AIM, LINE } from './line.constants'
import type { Piece, Scrap } from './scrap'

/* What the hook would bite: the hull, his mast, something that floats, a door that is stuck, or a thing that is small enough to come into his hands. */
export type Ringed = Spot & ({ is: 'hull' } | { is: 'mast'; less: number } | { is: 'scrap'; piece: Piece } | { is: 'load'; load: Lies['load'] } | { is: 'grip' })

interface Way { x: number; y: number; by: number }

/* Its end, and lower down on it: a round about the end is the wide one, so that is wanted before. */
const MASTS = [{ f: 1, is: 1 }, { f: 0.62, is: 1.6 }] as const

/* The nearest good thing the way he looks. What is ringed is what the hook takes. */
export class Aim {
  now: Ringed | null = null
  private due = 0
  /* The best found yet in this look: a ray need go no farther than where it could still be better. */
  private least = Infinity

  constructor(private readonly walker: Walker, private readonly scrap: Scrap, private readonly lying: Lying, private readonly door: StuckDoor | null = null) {}

  /* `side` and `up`: where the keys lead. */
  step(dt: number, side: number, up: number): void {
    const { now } = this
    if (now !== null && now.is === 'scrap') {
      Object.assign(now, { x: now.piece.x, y: now.piece.y })
    }
    this.due -= dt
    if (this.due <= 0) {
      this.look(side, up)
    }
  }

  look(side: number, up: number): void {
    const way = this.way(side, up)
    this.due = 1 / (way.by === AIM.feet ? AIM.calm : AIM.hz)
    const was = this.now
    let best: Ringed | null = null
    this.least = Infinity
    for (const k of this.all(way)) {
      const v = this.worth(k, way) * (was !== null && same(was, k) ? AIM.stays : 1)
      if (v < this.least) {
        this.least = v
        best = k
      }
    }
    this.now = best
  }

  /* Where he would shoot with nothing ringed. */
  way(side: number, up: number): Way {
    const { body, left } = this.walker
    const look = left ? -1 : 1
    if (body.mode === 'stand' || body.mode === 'mast' || body.mode === 'hold') {
      return { x: look * AIM.along, y: -AIM.up, by: AIM.feet }
    }
    if (side !== 0 || up !== 0) {
      const d = Math.hypot(side, up)
      return { x: side / d, y: -up / d, by: AIM.keys }
    }
    return { x: look * 0.94, y: -0.34, by: this.off ? 0 : AIM.air }
  }

  /* He drifts off, and nothing but the line stops him. */
  private get off(): boolean {
    const { body, on } = this.walker
    return body.mode === 'lost' || (body.mode === 'air' && gone(on, body))
  }

  private worth(k: Ringed, { x, y, by }: Way): number {
    const m = this.walker.middle
    const [dx, dy] = [k.x - m.x, k.y - m.y]
    const d = Math.hypot(dx, dy)
    const wide = 1 - (dx * x + dy * y) / d
    const { is } = k
    /* Whoever drifts off wants what holds, and that before all. */
    const kind = this.off ? (is === 'scrap' ? 4 : 1) : is === 'hull' ? this.hullKind(by) : AIM[is]
    /* A round on a short rope is a poor one. */
    const long = is === 'hull' || is === 'mast' ? d + Math.max(0, AIM.good - d) * AIM.short : d
    return long * (1 + by * wide) * kind * (is === 'mast' ? k.less : 1)
  }

  private hullKind(by: number): number {
    return this.off ? 1 : by === AIM.keys ? AIM.led : AIM.hull
  }

  /* Of the stuck door, while he stands to draw at it. */
  private get grip(): Spot | null {
    const { door, walker: { body: { mode } } } = this
    return mode === 'air' || mode === 'lost' ? null : (door?.grip ?? null)
  }

  private *all(way: Way): Generator<Ringed> {
    const { walker, walker: { on, middle: m, body }, scrap, lying } = this
    const inside = on.holds(body)
    const reach = this.off ? LINE.far : LINE.reach
    const seen = (at: Spot, off = 0): boolean => {
      const d = Math.hypot(at.x - m.x, at.y - m.y)
      return d > LINE.near && d < reach && met((x, y) => on.hard(x, y), m, at, AIM.clear + off) === null
    }
    for (const { load, x, y } of lying.all) {
      if (seen({ x, y }, 2)) {
        yield { is: 'load', load, x, y }
      }
    }
    const { grip } = this
    if (grip !== null && seen(grip)) {
      yield { is: 'grip', ...grip }
    }
    if (inside) {
      return
    }
    for (const piece of scrap.all) {
      if (!piece.broken && seen(piece)) {
        yield { is: 'scrap', piece, x: piece.x, y: piece.y }
      }
    }
    const { mast } = on.plan
    if (mast !== null && body.mode !== 'mast') {
      for (const { f, is } of MASTS) {
        const at = { x: mast.x0 + (mast.x1 - mast.x0) * f, y: mast.y0 + (mast.y1 - mast.y0) * f }
        if (seen(at)) {
          yield { is: 'mast', ...at, less: is }
        }
      }
    }
    const feet = walker.body.mode === 'stand' || walker.body.mode === 'mast'
    for (let k = 0; k < AIM.rays; k++) {
      const a = (k / AIM.rays) * TAU
      const [c, s] = [Math.cos(a), Math.sin(a)]
      if (way.by > AIM.air && c * way.x + s * way.y < 0) {
        continue
      }
      const goes = Math.min(reach, this.least / ((1 + way.by * (1 - c * way.x - s * way.y)) * this.hullKind(way.by) * AIM.stays) + AIM.clear)
      if (goes < LINE.near) {
        continue
      }
      const at = met((x, y) => on.hard(x, y), m, { x: m.x + c * goes, y: m.y + s * goes }, AIM.clear)
      if (at === null || Math.hypot(at.x - m.x, at.y - m.y) < LINE.near || (feet && at.y > m.y - AIM.over)) {
        continue
      }
      yield { is: 'hull', x: at.x - c, y: at.y - s }
    }
  }
}

const same = (a: Ringed, b: Ringed): boolean => (a.is === 'scrap' && b.is === 'scrap' ? a.piece === b.piece : a.is === b.is && Math.hypot(a.x - b.x, a.y - b.y) < 14)
