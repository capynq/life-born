import { clamp, TAU } from '../../base/math'
import { castTo } from '../../flight/point/cast'
import { NEARBY } from '../../flight/point/pointing.constants'
import { met } from '../../line/wrap'
import type { StuckDoor } from '../faults/door'
import type { Lies, Lying } from '../loads/lying'
import type { Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import { gone } from '../walk/body'
import { AIM, LINE, MAST } from './line.constants'
import type { Piece, Scrap } from './scrap'

/* What the hook would bite: the hull, his mast, something that floats, a door that is stuck, a rail in a room the air goes out of, the old one, or a thing that is small enough to come into his hands. */
export type Ringed = Spot & ({ is: 'hull' } | { is: 'mast'; less: number } | { is: 'scrap'; piece: Piece } | { is: 'load'; load: Lies['load'] } | { is: 'grip' } | { is: 'rail' } | { is: 'guard' })

const NONE: readonly Spot[] = []

interface Way { x: number; y: number; by: number }

/* Its end, and lower down on it: a round about the end is the wide one, so that is wanted before. */
const MASTS = [{ f: 1, is: 1 }, { f: 0.62, is: 1.6 }] as const

/* What the hook takes: while the pointer leads what that lies on, or the closest good thing by it; else the nearest good thing the way he looks. */
export class Aim {
  now: Ringed | null = null
  /* What the pointer is on lies out of reach, and nothing else is by it. */
  beyond = false
  /* Where something hard stands in the way of the pointer. */
  stopped: Spot | null = null
  private due = 0
  /* The best found yet in this look: a ray need go no farther than where it could still be better. */
  private least = Infinity

  constructor(private readonly walker: Walker, private readonly scrap: Scrap, private readonly lying: Lying, private readonly door: StuckDoor | null = null, private readonly points?: () => Spot | null, private readonly rails?: () => readonly Spot[] | undefined, private readonly prey?: () => Spot | null) {}

  /* `side` and `up`: where the keys lead. */
  step(dt: number, side: number, up: number): void {
    const { now } = this
    if (now !== null && now.is === 'scrap') {
      Object.assign(now, { x: now.piece.x, y: now.piece.y })
    } else if (now !== null && now.is === 'guard') {
      const at = this.prey?.() ?? null
      this.now = at === null ? null : { is: 'guard', ...at }
    }
    this.due -= dt
    if (this.due <= 0) {
      this.look(side, up)
    }
  }

  look(side: number, up: number): void {
    const point = this.points?.() ?? null
    if (point !== null) {
      this.led(point)
      return
    }
    this.beyond = false
    this.stopped = null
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

  /* By the pointer: only how far a thing is from it counts. */
  private led(point: Spot): void {
    const { walker: { middle: m }, now: was } = this
    this.due = 0
    this.now = null
    this.beyond = false
    let least: number = this.off ? NEARBY.lost : NEARBY.catch
    for (const { k, off } of this.by(point)) {
      const v = off * (was !== null && same(was, k) ? NEARBY.stays : 1)
      if (v < least) {
        least = v
        this.beyond = Math.hypot(k.x - m.x, k.y - m.y) >= this.reach
        this.now = this.beyond ? null : k
      }
    }
  }

  private get reach(): number {
    return this.off ? LINE.far : LINE.reach
  }

  /* Where the hook would come to on the way to the pointer; null while that does not lead. */
  toward(from: Spot): Spot | null {
    const point = this.points?.() ?? null
    const { stopped } = this
    const far = stopped === null ? Infinity : Math.hypot(stopped.x - from.x, stopped.y - from.y)
    return point === null ? null : castTo(from, point, LINE.near, Math.min(this.reach, far))
  }

  /* What there is by the pointer, and how far from it. */
  private *by(point: Spot): Generator<{ k: Ringed; off: number }> {
    const { walker: { on, middle: m, body }, scrap, lying } = this
    const off = (at: Spot, r = 0): number => Math.max(0, Math.hypot(at.x - point.x, at.y - point.y) - r)
    const seen = (at: Spot, more = 0): boolean => Math.hypot(at.x - m.x, at.y - m.y) > LINE.near && met((x, y) => on.hard(x, y), m, at, AIM.clear + more) === null
    const inside = on.holds(body)
    for (const { load, x, y } of lying.all) {
      if (seen({ x, y }, 2)) {
        yield { k: { is: 'load', load, x, y }, off: off({ x, y }) }
      }
    }
    for (const k of this.fast()) {
      if (seen(k)) {
        yield { k, off: off(k, k.is === 'guard' ? AIM.wide : 0) }
      }
    }
    for (const piece of inside ? [] : scrap.all) {
      if (!piece.broken && seen(piece)) {
        yield { k: { is: 'scrap', piece, x: piece.x, y: piece.y }, off: off(piece, piece.r) }
      }
    }
    const { mast } = on.plan
    if (mast !== null && body.mode !== 'mast' && !inside) {
      const [dx, dy] = [mast.x1 - mast.x0, mast.y1 - mast.y0]
      const f = clamp(((point.x - mast.x0) * dx + (point.y - mast.y0) * dy) / (dx * dx + dy * dy), MAST.from, 1)
      const at = { x: mast.x0 + dx * f, y: mast.y0 + dy * f }
      if (seen(at)) {
        yield { k: { is: 'mast', ...at, less: 1 }, off: off(at) }
      }
    }
    const far = Math.hypot(point.x - m.x, point.y - m.y) || 1
    const [c, s] = [(point.x - m.x) / far, (point.y - m.y) / far]
    const goes = far + (this.off ? NEARBY.lost : NEARBY.catch)
    const at = met((x, y) => on.hard(x, y), m, { x: m.x + c * goes, y: m.y + s * goes }, AIM.clear)
    this.stopped = at
    if (at === null || inside || Math.hypot(at.x - m.x, at.y - m.y) < LINE.near || (this.stands && at.y > m.y - AIM.over)) {
      return
    }
    /* A wall in the way is what the hook meets, however deep behind its face the pointer lies. */
    yield { k: { is: 'hull', x: at.x - c, y: at.y - s }, off: Math.min(off(at), NEARBY.catch * NEARBY.wall) }
  }

  private get stands(): boolean {
    const { mode } = this.walker.body
    return mode === 'stand' || mode === 'mast'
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

  /* What stands in a room for a hook: the grip of a door, rails, and the old one. */
  private *fast(): Generator<Ringed> {
    const { grip } = this
    const prey = this.prey?.() ?? null
    if (grip !== null) {
      yield { is: 'grip', ...grip }
    }
    for (const at of this.rails?.() ?? NONE) {
      yield { is: 'rail', ...at }
    }
    if (prey !== null) {
      yield { is: 'guard', ...prey }
    }
  }

  private *all(way: Way): Generator<Ringed> {
    const { walker: { on, middle: m, body }, scrap, lying, reach } = this
    const inside = on.holds(body)
    const seen = (at: Spot, off = 0): boolean => {
      const d = Math.hypot(at.x - m.x, at.y - m.y)
      return d > LINE.near && d < reach && met((x, y) => on.hard(x, y), m, at, AIM.clear + off) === null
    }
    for (const { load, x, y } of lying.all) {
      if (seen({ x, y }, 2)) {
        yield { is: 'load', load, x, y }
      }
    }
    for (const k of this.fast()) {
      if (seen(k) && (k.is !== 'guard' || (k.x - m.x) * way.x > 0)) {
        yield k
      }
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
    const feet = this.stands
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
