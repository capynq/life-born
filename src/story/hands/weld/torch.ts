import { hash, TAU } from '../../base/math'
import { seenAt, type Bench } from '../bench'
import { ARM, TORCH } from '../hands.constants'
import { SPARKS } from '../things/inks.constants'
import type { HullSpots } from '../hullSpots'
import { toward, type Reach, type Seam, type Spot } from './seam'

export interface Flame {
  seam: Seam
  x: number
  y: number
  hot: boolean
  mouse: boolean
}

/* Welding: hold, and go along the seam. By hand the flame follows the pointer, by key the way one pushes. */
export class Torch {
  flame: Flame | null = null
  private due = 0
  private n = 0

  constructor(private readonly bench: Bench, private readonly spots: HullSpots, private readonly closed: (seam: Seam) => void) {}

  private reach(seam: Seam): number {
    const { pilot, here } = this.bench
    const h = this.spots.at(seam.part)
    return Math.hypot(h.x - pilot.col, h.y - seenAt(here, pilot) + ARM.breast)
  }

  near(seam: Seam): boolean {
    return this.reach(seam) < TORCH.near
  }

  light(seam: Seam, at: Spot | null): void {
    const h = this.spots.at(seam.part)
    const { pilot, here } = this.bench
    const s = seam.start(pilot.col + Math.cos(pilot.look) * TORCH.eyes - h.x, seenAt(here, pilot) - ARM.breast + Math.sin(pilot.look) * TORCH.eyes - h.y)
    this.flame = { seam, x: at?.x ?? h.x + s.x, y: at?.y ?? h.y + s.y, hot: false, mouse: at !== null }
  }

  /* By the key at the nearest open seam; true if there is one. */
  strike(): boolean {
    const seam = this.spots.seams.filter((k) => k.left > 0 && this.reach(k) < TORCH.key).sort((a, b) => this.reach(a) - this.reach(b))[0]
    if (seam === undefined) {
      return false
    }
    this.light(seam, null)
    return true
  }

  step(dt: number, r: Reach): void {
    const w = this.flame
    if (w === null) {
      return
    }
    if (!(w.mouse ? r.held : r.key) || w.seam.left === 0) {
      this.flame = null
      return
    }
    const h = this.spots.at(w.seam.part)
    const { pilot } = this.bench
    pilot.stop()
    pilot.goal = null
    pilot.turn(h.x < pilot.col ? -1 : 1, 0)
    this.lead(dt, w, h, r)
    w.hot = w.seam.melt(w.x - h.x, w.y - h.y, TORCH.melt)
    this.sparks(dt, w, h)
    if (w.seam.left === 0) {
      this.flame = null
      this.closed(w.seam)
    }
  }

  private lead(dt: number, w: Flame, h: Spot, r: Reach): void {
    const own = { x: w.x - h.x, y: w.y - h.y }
    const hand = { x: r.x - h.x, y: r.y - h.y }
    const to = w.mouse ? toward(own, w.seam.nearest(hand.x, hand.y, TORCH.snap) ?? hand, TORCH.hand * dt) : w.seam.along(own, r.wx, r.wy, TORCH.push * dt)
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
