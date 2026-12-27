import { hash, TAU } from '../../base/math'
import type { Answerer, Force, Lead, Target } from '../../force/force'
import type { Stroke, Use } from '../../force/use'
import type { Gear } from '../../gear/gear'
import { seenAt, type Bench } from '../bench'
import { ARM, TORCH } from '../hands.constants'
import { SPARKS } from '../things/inks.constants'
import type { HullSpots } from '../hullSpots'
import { Melting, type Flame } from './melting'
import { toward, type Seam, type Spot } from './seam'


/* Welding: hold, and go along the seam. By hand the flame follows the pointer, by key the way one pushes. */
export class Torch implements Answerer {
  private due = 0
  private n = 0

  constructor(private readonly bench: Bench, private readonly spots: HullSpots, private readonly closed: (seam: Seam) => void, private readonly use: Use, private readonly table: Gear['table']) {}

  get flame(): Flame | null {
    const { target } = this.use
    return target instanceof Melting ? target.flame : null
  }

  aim(force: Force, x: number, y: number): Target | null {
    const seam = force === 'heat' ? this.spots.seamAt(x, y, TORCH.seam) : null
    if (seam === null) {
      return null
    }
    const h = this.spots.at(seam.part)
    return this.melting(seam, Math.hypot(h.x - x, h.y - y))
  }

  private melting(seam: Seam, off: number): Melting {
    return new Melting(this, seam, this.spots.stand(seam.part), off)
  }

  private reach(seam: Seam): number {
    const { pilot, here } = this.bench
    const h = this.spots.at(seam.part)
    return Math.hypot(h.x - pilot.col, h.y - seenAt(here, pilot) + ARM.breast)
  }

  near(seam: Seam): boolean {
    return this.reach(seam) < TORCH.near
  }

  /* The flame at the gap nearest to him, or under the pointer. */
  kindle(seam: Seam, { x, y, mouse }: Lead): Flame {
    const h = this.spots.at(seam.part)
    const { pilot, here } = this.bench
    const s = seam.start(pilot.col + Math.cos(pilot.look) * TORCH.eyes - h.x, seenAt(here, pilot) - ARM.breast + Math.sin(pilot.look) * TORCH.eyes - h.y)
    return { seam, x: mouse ? x : h.x + s.x, y: mouse ? y : h.y + s.y, hot: false, mouse }
  }

  /* `keyed`: it burns as long as the key is down, though the pointer leads it. */
  light(seam: Seam, at: Spot | null, keyed = at === null): void {
    const { reach, strength } = this.table.torch
    const stroke: Stroke = { force: 'heat', reach, strength, by: 'pilot' }
    this.use.begin(this.melting(seam, 0), stroke, this.bench.pilot, at, undefined, keyed)
  }

  /* The nearest open seam, however far. */
  get open(): Seam | undefined {
    return this.spots.seams.filter((k) => k.left > 0).sort((a, b) => this.reach(a) - this.reach(b))[0]
  }

  /* Whether the key would weld that one where he stands; behind her nobody would see it. */
  lies(seam: Seam): boolean {
    const { pilot, ship } = this.bench
    return seam.left > 0 && pilot.row >= ship.row && this.reach(seam) < TORCH.key
  }

  get within(): Seam | undefined {
    const { open } = this
    return open !== undefined && this.lies(open) ? open : undefined
  }

  /* By the key at that seam; true if there is one. A pointer that leads and lies on her there leads the flame. */
  strike(pointer: Spot | null = null): boolean {
    const seam = this.within
    if (seam === undefined) {
      return false
    }
    const h = this.spots.at(seam.part)
    const led = pointer !== null && Math.hypot(pointer.x - h.x, pointer.y - h.y) < TORCH.near
    this.light(seam, led ? pointer : null, true)
    return true
  }

  burn(w: Flame, by: Lead, dt: number): void {
    const h = this.spots.at(w.seam.part)
    const { pilot } = this.bench
    pilot.turn(h.x < pilot.col ? -1 : 1, 0)
    this.lead(dt, w, h, by)
    w.hot = w.seam.melt(w.x - h.x, w.y - h.y, TORCH.melt)
    this.sparks(dt, w, h)
    if (w.seam.left === 0) {
      this.closed(w.seam)
    }
  }

  private lead(dt: number, w: Flame, h: Spot, by: Lead): void {
    const own = { x: w.x - h.x, y: w.y - h.y }
    const hand = { x: by.x - h.x, y: by.y - h.y }
    const to = w.mouse && by.mouse ? toward(own, w.seam.nearest(hand.x, hand.y, TORCH.snap) ?? hand, TORCH.hand * dt) : w.seam.along(own, by.wx, by.wy, TORCH.push * dt)
    w.x = h.x + to.x
    w.y = h.y + to.y
  }

  private sparks(dt: number, w: Flame, h: Spot): void {
    const row = this.bench.ship.row + 14
    const on = w.seam.nearest(w.x - h.x, w.y - h.y, TORCH.off) !== null
    this.due += on ? dt * (w.hot ? TORCH.hot : TORCH.cold) : 0
    for (; this.due >= 1; this.due--) {
      const q = this.n++
      const a = hash(q, 81) * TAU
      const v = 20 + 34 * hash(q, 82)
      this.bench.puffs.add({ x: w.x, y: row, z: row - w.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, vz: 14 + 30 * hash(q, 83), life: 0.3 + 0.4 * hash(q, 84), r: 0.6, grow: 0, c: SPARKS[hash(q, 85) < 0.4 ? 0 : 1], a: 1, fall: 95 })
    }
  }
}
