import { clamp, TAU } from '../../base/math'
import { castTo } from '../../flight/point/cast'
import { NEARBY } from '../../flight/point/pointing.constants'
import { groundAt, seenAt } from '../../hands/bench'
import type { Hands } from '../../hands/hands'
import type { Boat } from '../../village/folk/boats'
import type { Person } from '../../village/folk/person'
import { apart } from '../../village/lay/lie'
import { EDGE } from '../pilot/pilot.constants'
import { FORE, WET } from '../ground/ground.constants'
import type { Cell, Here } from '../here'
import type { Drifts } from './heavy/drifts'
import { boatHaul, driftHaul, loadHaul, soulHaul, type Haul } from './haul'
import { LOST } from '../../yonder/yonder.constants'
import { AIM, LINE, WORTH } from './line.constants'
import type { Souls } from './souls'

interface Push { x: number; y: number }
type Point = Push

/* What the hook would bite: something that stands and draws him to it, something loose that comes to him, or one who lives here. `up`: how high over its foot it sits. */
export type Ringed = { col: number; row: number; up: number; r: number; worth: number } & ({ is: 'fast' } | { is: 'haul'; haul: Haul } | { is: 'folk'; who: Person })

/* What lives here and moves. */
export interface Living {
  folk(): Iterable<Person>
  boats(): Iterable<Boat>
  /* What runs from the rope, and what it is worth to be ringed. */
  beasts(): Iterable<{ haul: Haul; worth: number }>
}

/* What F takes. While the pointer leads it is what that lies on, or the closest good thing by it; else of all in reach the nearest good thing the way he looks. */
export class Aim {
  now: Ringed | null = null
  /* What the pointer is on lies out of reach, and nothing else is by it. */
  beyond = false
  private due = 0
  private point: Point | null = null
  private long = 0

  constructor(private readonly here: Here, private readonly hands: Hands, private readonly drifts: Drifts, private readonly living: Living, private readonly souls: Souls, private readonly frame: { w: number; h: number }) {}

  /* `aloft`: only what stands is any use. `reach`: farther from where he could not get away. `point`: where the pointer lies in the picture of the ground, null while it does not lead. */
  step(dt: number, push: Push, aloft: boolean, reach: number, point: Point | null = null): void {
    this.due -= dt
    this.point = point
    this.long = reach
    const { now } = this
    if (now?.is === 'haul') {
      now.col = now.haul.what.col
      now.row = now.haul.what.row
    } else if (now?.is === 'folk') {
      now.col = now.who.col
      now.row = now.who.row
    }
    if (point !== null) {
      this.points(point, aloft, reach)
    } else if (this.due <= 0) {
      this.look(push, aloft, reach)
    }
  }

  /* On the way to the pointer from his hand, no farther than the rope is long; null while it does not lead. */
  toward(hand: Point): Point | null {
    return this.point === null ? null : castTo(hand, this.point, LINE.near, this.long, FORE)
  }

  /* By the pointer: only how far a thing is from it counts, wherever he looks and whatever it is worth. */
  private points(point: Point, aloft: boolean, reach: number): void {
    const { hands: { bench: { pilot } }, now: was } = this
    this.due = 0
    this.now = null
    this.beyond = false
    let least = Infinity
    for (const k of this.all(aloft, reach, point)) {
      const far = apart(k, pilot)
      const v = this.offBy(k, point) * (was !== null && same(was, k) ? NEARBY.stays : 1)
      if (v >= least || far < (k.is === 'fast' ? LINE.near : LINE.hand) || !this.seen(k)) {
        continue
      }
      least = v
      this.beyond = far > reach
      this.now = this.beyond ? null : k
    }
  }

  /* Under 1: the pointer lies on it, and what stands there for good comes after what does not. A trunk is as good as its crown. Too far from it, it is not meant. */
  private offBy(k: Ringed, { x, y }: Point): number {
    const foot = seenAt(this.here, k)
    const d = Math.hypot(k.col - x, clamp(y, foot - k.up, foot) - y)
    if (d > k.r + NEARBY.catch) {
      return Infinity
    }
    return d > k.r ? 1 + d - k.r : (d / k.r + (k.is === 'fast' ? 1 : 0)) / 2
  }

  look(push: Push, aloft: boolean, reach: number): void {
    this.due = 1 / AIM.hz
    this.beyond = false
    const { pilot } = this.hands.bench
    const keys = push.x !== 0 || push.y !== 0
    const d = Math.hypot(push.x, push.y) || 1
    const [x, y] = keys ? [push.x / d, push.y / d] : lookOf(pilot.look)
    const by = keys ? AIM.keys : AIM.by
    const was = this.now
    let best: Ringed | null = null
    let least = Infinity
    for (const k of this.all(aloft, reach)) {
      const [dx, dy] = [k.col - pilot.col, (k.row - pilot.row) / FORE]
      const far = Math.hypot(dx, dy)
      if (far > reach || far < (k.is === 'fast' ? LINE.near : LINE.hand)) {
        continue
      }
      if (!this.seen(k)) {
        continue
      }
      const v = (far + AIM.even) * (1 + by * (1 - (dx * x + dy * y) / far)) * k.worth * (was !== null && same(was, k) ? AIM.stays : 1)
      if (v < least) {
        least = v
        best = k
      }
    }
    this.now = best
  }

  /* Whether one sees it. */
  private seen({ col, row, up }: Ringed): boolean {
    const x = this.here.x(col)
    const y = this.here.y(row, col) - up
    return this.frame.w === Infinity || (x > 6 && y > 6 && x < this.frame.w - 6 && y < this.frame.h - 6)
  }

  clear(): void {
    this.now = null
    this.beyond = false
    this.due = 0
  }

  /* `point`: only what may lie by it. */
  private *all(aloft: boolean, reach: number, point: Point | null = null): Generator<Ringed> {
    yield* this.fixed(reach, point)
    const loose = aloft ? AIM.air : 1
    for (const k of this.haulable()) {
      yield { is: 'haul', haul: k.haul, col: k.haul.what.col, row: k.haul.what.row, up: k.haul.up, r: k.haul.r, worth: k.worth * loose }
    }
    if (aloft) {
      return
    }
    for (const who of this.living.folk()) {
      if (!who.hidden && !who.swims && who.fallen <= 0) {
        yield { is: 'folk', who, col: who.col, row: who.row, up: 9, r: 9, worth: WORTH.folk }
      }
    }
  }

  private *haulable(): Generator<{ haul: Haul; worth: number }> {
    const { here, hands, living } = this
    for (const k of hands.bench.yard.things) {
      if (k.air === null && k.out !== true) {
        yield { haul: loadHaul(hands, k), worth: WORTH.load }
      }
    }
    for (const k of this.drifts.all) {
      yield { haul: driftHaul(here, k), worth: WORTH.drift }
    }
    for (const k of living.boats()) {
      if (here.wet(k.col, k.row) > WET.land) {
        yield { haul: boatHaul(here, k), worth: WORTH.boat }
      }
    }
    yield* living.beasts()
    for (const who of living.folk()) {
      if (who.swims) {
        yield { haul: soulHaul(here, who, this.souls), worth: WORTH.soul }
      }
    }
  }

  private *fixed(reach: number, point: Point | null): Generator<Ringed> {
    const { here, hands: { bench: { pilot, ship } } } = this
    const g = here.ground
    if (g === null) {
      return
    }
    const by = point === null ? (k: Cell): boolean => Math.abs(k.col - pilot.col) < reach && apart(k, pilot) < reach : (k: Cell): boolean => Math.abs(k.col - point.x) < NEARBY.catch * 2
    const near = (k: Cell): boolean => by(k) && k.col > EDGE.x + 8 && k.row > EDGE.top + 8 && k.col < g.w - EDGE.x - 8 && k.row < g.h - EDGE.foot - 8
    for (const k of g.trees) {
      if (k.high > 9 && near(k)) {
        yield { is: 'fast', col: k.col, row: k.row, up: k.high * 0.72, r: 6, worth: WORTH.tree }
      }
    }
    for (const k of g.stones) {
      if (k.r > 3 && near(k)) {
        yield { is: 'fast', col: k.col, row: k.row, up: 0, r: Math.min(10, k.r + 2), worth: WORTH.stone }
      }
    }
    for (const k of [...(g.isles ?? []), ...(g.yonder?.isles ?? [])]) {
      if (near(k)) {
        yield { is: 'fast', col: k.col, row: k.row, up: 0, r: 8, worth: WORTH.isle }
      }
    }
    if (near(ship)) {
      yield { is: 'fast', col: ship.col, row: ship.row, up: 34, r: 7, worth: WORTH.ship }
    }
    if (point === null) {
      for (let k = 0; k < AIM.rays; k++) {
        yield* this.edges((k / AIM.rays) * TAU, reach, false)
      }
      return
    }
    const at = groundAt(here, point.x, point.y)
    yield* this.edges(Math.atan2((at.row - pilot.row) / FORE, at.col - pilot.col), apart(at, pilot) + NEARBY.catch + AIM.inland, true)
  }

  /* The shores beyond water or a cleft, and the tops of the steps he cannot climb: along one way the first, or `every` one. */
  private *edges(a: number, reach: number, every: boolean): Generator<Ringed> {
    const { here, hands: { bench: { pilot } } } = this
    const g = here.ground
    if (g !== null) {
      const [c, s] = [Math.cos(a) * AIM.stride, Math.sin(a) * AIM.stride * FORE]
      let gap = false
      let was = here.height(pilot.col, pilot.row)
      for (let n = 1; n * AIM.stride < reach - AIM.inland; n++) {
        const [col, row] = [pilot.col + c * n, pilot.row + s * n]
        if (here.at(col, row) < 0 || col < EDGE.x + 14 || row < EDGE.top + 14 || col > g.w - EDGE.x - 14 || row > g.h - EDGE.foot - 14) {
          break
        }
        const wet = here.wet(col, row)
        const deep = here.deep(col, row)
        const lost = deep <= LOST
        const h = Math.max(LOST, deep)
        const open = wet > WET.land || lost
        if (!open && (gap || h - was > AIM.rise) && n * AIM.stride > LINE.near) {
          const to = { col: col + Math.cos(a) * AIM.inland, row: row + Math.sin(a) * AIM.inland * FORE }
          const firm = here.wet(to.col, to.row) < WET.deep && !here.lost(to.col, to.row)
          const at = firm ? to : { col, row }
          yield { is: 'fast', ...at, up: 0, r: 6, worth: WORTH.shore }
          if (!every) {
            break
          }
          gap = false
        }
        gap ||= wet >= WET.deep || lost
        was = h
      }
    }
  }
}

const lookOf = (a: number): [number, number] => [Math.cos(a), Math.sin(a)]

const same = (a: Ringed, b: Ringed): boolean => (a.is === 'haul' && b.is === 'haul' ? a.haul.what === b.haul.what : a.is === 'folk' && b.is === 'folk' ? a.who === b.who : a.is === b.is && apart(a, b) < 16)
