import { clamp, hash, TAU, type RGB } from '../../base/math'
import type { Answerers } from '../../force/answerers'
import type { Gear } from '../../gear/gear'
import { FORE, WET } from '../../land/ground/ground.constants'
import { nearestFirm } from '../../land/footing'
import type { Cell } from '../../land/here'
import { seenAt, type Bench } from '../bench'
import { FALL, SEND_S } from '../hands.constants'
import { LIVELY, WATERY } from './inks.constants'
import type { Goal, HullSpots } from '../hullSpots'
import { isBall, NO_ID, type Item, type Load, type Thing, type Tossed } from './load'
import { inWreck } from '../yard/yard'

/* On its way to her by itself. */
export interface Sent {
  item: Item
  x: number
  y: number
  t: number
  to: Goal
}

const RIM = { side: 8, top: 22 } as const
const DROPS = [[0, 0], [7, 2], [-6, 3], [1, -5]] as const

/* What nobody holds: it flies, falls and comes to rest, or goes to where she takes it. */
export class Loose {
  readonly sent: Sent[] = []
  private n = 0

  constructor(private readonly bench: Bench, private readonly spots: HullSpots, private readonly arrive: (item: Item, to: Goal) => void, private readonly blows: Answerers, private readonly table: Gear['table']) {}

  /* What is hers and lies about, and whatever he threw that is still in the air. A find that the rope let go of is the ground's till he has had it in his hands. */
  get astray(): Thing[] {
    const { yard: { things, key }, finds } = this.bench
    return things.filter((k) => k.id === NO_ID || (k.air !== null && (k.id < 0 || key === null || finds.gone(key, k.id))))
  }

  send(item: Item, x: number, y: number, to: Goal, t = 0): void {
    this.sent.push({ item, x, y, to, t })
  }

  toss(item: Item, at: Cell, air: Tossed, how: Pick<Thing, 'out' | 'laid' | 'given' | 'whole'> = {}): Thing | null {
    const g = this.bench.here.ground
    if (g === null) {
      return null
    }
    const thing: Thing = { ...item, col: clamp(at.col, RIM.side, g.w - RIM.side - 1), row: clamp(at.row, RIM.top, g.h - RIM.side - 1), air, ...how }
    this.judge(thing, air)
    this.bench.yard.things.push(thing)
    return thing
  }

  /* It is water on its way through the air, out of its glass. */
  pours(k: Thing): boolean {
    return k.bursts === true && k.air !== null && k.out !== true
  }

  /* Once, as it leaves the ground or his hands: whether the water stays in its glass, by where it will come down. */
  judge(k: Thing, air: Tossed): void {
    const s = (air.vz + Math.sqrt(air.vz ** 2 + 2 * FALL.pull * air.z)) / FALL.pull
    k.bursts = isBall(k.kind) && !this.softly(k, air, { col: k.col + air.vc * s, row: k.row + air.vr * s })
  }

  /* It lies here no more, nor when one comes again. */
  drop(k: Thing): void {
    const { yard: { things, key }, finds } = this.bench
    things.splice(things.indexOf(k), 1)
    if (key !== null) {
      finds.take(key, k.id)
    }
  }

  /* Drops all round, each its own way. */
  spray(at: Cell, kind: Load, n: number): void {
    const inks = kind === 'green' ? LIVELY : WATERY
    for (let k = 0; k < n; k++) {
      const q = this.n++
      const a = hash(q, 41) * TAU
      const v = 12 + 26 * hash(q, 42)
      this.bench.puffs.add({ x: at.col, y: at.row, z: 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: 18 + 26 * hash(q, 43), life: 0.7, r: 0.8, grow: 0, c: inks[k % 2], a: 0.9, fall: 80 })
    }
  }

  step(dt: number): void {
    for (const k of [...this.sent]) {
      k.t += dt / SEND_S
      if (k.t >= 1) {
        this.sent.splice(this.sent.indexOf(k), 1)
        this.arrive(k.item, k.to)
      }
    }
    for (const k of [...this.bench.yard.things]) {
      if (k.air !== null) {
        this.fly(k, k.air, dt)
      }
    }
  }

  private fly(k: Thing, air: Tossed, dt: number): void {
    const { here } = this.bench
    air.vz -= FALL.pull * dt
    air.z += air.vz * dt
    this.move(k, air, dt)
    const y = seenAt(here, k) - air.z
    const to = k.out === true ? null : this.spots.takes(k.kind, k.col, y, 10)
    if (to !== null && air.z > 1) {
      this.drop(k)
      this.send(k, k.col, y, to, 0.3)
    } else if (air.z <= 0 && air.vz <= 0) {
      this.land(k, air)
    }
  }

  /* Over the ground, back from a step in it or from the old hull; what the deep gives back comes over its edge. */
  private move(k: Thing, air: Tossed, dt: number): void {
    const { here, yard } = this.bench
    const g = here.ground
    if (g === null) {
      return
    }
    const to = { col: clamp(k.col + air.vc * dt, RIM.side, g.w - RIM.side - 1), row: clamp(k.row + air.vr * dt, RIM.top, g.h - RIM.side - 1) }
    const rise = here.height(to.col, to.row) - here.height(k.col, k.row)
    if ((rise > air.z + FALL.step && air.back !== true) || inWreck(yard.wreck, to.col, to.row, -6)) {
      air.vc *= -FALL.blunt
      air.vr *= -FALL.blunt
      return
    }
    k.col = to.col
    k.row = to.row
    air.z = Math.max(0, air.z - rise)
  }

  /* It strikes the ground: water bursts, and life with it; all else bounces and lies, and the deep sea gives it back, as does the cleft. */
  /* The ball is a piece of gear: what it does where it bursts is its row. */
  private burst({ col, row }: Thing): void {
    const { forces, reach, strength } = this.table.ball
    for (const force of forces) {
      this.blows.send({ force, at: { col, row }, dir: { x: 0, y: 0 }, reach, strength, by: 'pilot' })
    }
  }

  private land(k: Thing, air: Tossed): void {
    const { here, tracks } = this.bench
    const wet = here.wet(k.col, k.row)
    air.z = 0
    if (wet > 0) {
      tracks.ring(k.col, k.row)
    }
    if (k.bursts === true) {
      this.spray(k, k.kind, 22)
      this.drop(k)
      this.burst(k)
      if (wet === 0) {
        tracks.soak(k.col, k.row, k.kind === 'green')
      }
      for (const [a, b] of k.kind === 'green' ? DROPS : []) {
        this.bench.sow({ col: k.col + a, row: k.row + b })
      }
      return
    }
    if (wet > 0) {
      this.spray(k, 'water', 9)
    } else {
      this.dust(k)
    }
    if (wet >= WET.deep || here.lost(k.col, k.row)) {
      const to = nearestFirm(here, k)
      const up = Math.max(0, here.height(to.col, to.row) - here.height(k.col, k.row))
      const vz = Math.sqrt(FALL.deep ** 2 + 2 * FALL.pull * up)
      const s = (vz + FALL.deep) / FALL.pull
      k.air = { z: 0, vz, vc: (to.col - k.col) / s, vr: (to.row - k.row) / s, back: true }
    } else if (air.vz < -FALL.soft && air.back !== true) {
      air.vz *= -FALL.bounce
      air.vc *= FALL.slide
      air.vr *= FALL.slide
    } else {
      this.rest(k)
    }
  }

  /* Set down before those who live here, or by them before him, it stays whole. */
  private softly(k: Thing, { vc, vr }: Tossed, to: Cell): boolean {
    const { here, folk } = this.bench
    return k.whole === true || (k.laid === true && Math.hypot(vc, vr) < FALL.gentle && here.wet(to.col, to.row) === 0 && folk.among(to))
  }

  private rest(k: Thing): void {
    const { finds, yard } = this.bench
    k.air = null
    if (yard.key !== null) {
      finds.back(yard.key, k.id)
    }
  }

  dust(at: Cell, n = 5): void {
    const { puffs } = this.bench
    for (let k = 0; k < n; k++) {
      const q = this.n++
      puffs.add({ x: at.col + (hash(q, 44) - 0.5) * 12, y: at.row, z: 1, vx: (hash(q, 45) - 0.5) * 30, vy: 4 * FORE, vz: 4, life: 0.8, r: 1.6, grow: 6, c: puffs.dust, a: 0.4 })
    }
  }

  /* A ring of small lights where something went well. */
  cheer(at: { x: number; y: number }, row: number, n: number, wide: number, c: RGB): void {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU
      this.bench.puffs.add({ x: at.x, y: row, z: row - at.y, vx: Math.cos(a) * wide, vy: Math.sin(a) * wide * 0.55, vz: 10, life: 0.55, r: 0.7, grow: 0, c, a: 1, fall: 36 })
    }
  }
}
