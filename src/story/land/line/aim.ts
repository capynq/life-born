import { TAU } from '../../base/math'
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

/* What the hook would bite: something that stands and draws him to it, something loose that comes to him, or one who lives here. `up`: how high over its foot it sits. */
export type Ringed = { col: number; row: number; up: number; r: number; worth: number } & ({ is: 'fast' } | { is: 'haul'; haul: Haul } | { is: 'folk'; who: Person })

/* What lives here and moves. */
export interface Living {
  folk(): Iterable<Person>
  boats(): Iterable<Boat>
  /* What runs from the rope, and what it is worth to be ringed. */
  beasts(): Iterable<{ haul: Haul; worth: number }>
}

/* Of all in reach the nearest good thing the way he looks; that is what F takes. */
export class Aim {
  now: Ringed | null = null
  private due = 0

  constructor(private readonly here: Here, private readonly hands: Hands, private readonly drifts: Drifts, private readonly living: Living, private readonly souls: Souls, private readonly frame: { w: number; h: number }) {}

  /* `aloft`: only what stands is any use. `reach`: farther from where he could not get away. */
  step(dt: number, push: Push, aloft: boolean, reach: number): void {
    this.due -= dt
    const { now } = this
    if (now?.is === 'haul') {
      now.col = now.haul.what.col
      now.row = now.haul.what.row
    } else if (now?.is === 'folk') {
      now.col = now.who.col
      now.row = now.who.row
    }
    if (this.due <= 0) {
      this.look(push, aloft, reach)
    }
  }

  look(push: Push, aloft: boolean, reach: number): void {
    this.due = 1 / AIM.hz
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
    this.due = 0
  }

  private *all(aloft: boolean, reach: number): Generator<Ringed> {
    yield* this.fixed(reach)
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

  private *fixed(reach: number): Generator<Ringed> {
    const { here, hands: { bench: { pilot, ship } } } = this
    const g = here.ground
    if (g === null) {
      return
    }
    const near = (k: Cell): boolean => Math.abs(k.col - pilot.col) < reach && apart(k, pilot) < reach && k.col > EDGE.x + 8 && k.row > EDGE.top + 8 && k.col < g.w - EDGE.x - 8 && k.row < g.h - EDGE.foot - 8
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
    yield* this.edges(reach)
  }

  /* The shores beyond water or a cleft, and the tops of the steps he cannot climb: along each way the first. */
  private *edges(reach: number): Generator<Ringed> {
    const { here, hands: { bench: { pilot } } } = this
    const g = here.ground
    for (let k = 0; k < AIM.rays && g !== null; k++) {
      const a = (k / AIM.rays) * TAU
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
          break
        }
        gap ||= wet >= WET.deep || lost
        was = h
      }
    }
  }
}

const lookOf = (a: number): [number, number] => [Math.cos(a), Math.sin(a)]

const same = (a: Ringed, b: Ringed): boolean => (a.is === 'haul' && b.is === 'haul' ? a.haul.what === b.haul.what : a.is === 'folk' && b.is === 'folk' ? a.who === b.who : a.is === b.is && apart(a, b) < 16)
