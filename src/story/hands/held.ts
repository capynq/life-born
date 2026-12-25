import { Soft } from '../base/soft'
import { nearestShallow } from '../land/footing'
import { groundAt, seenAt, type Bench } from './bench'
import { ARM, EAGER } from './hands.constants'
import type { HullSpots } from './hullSpots'
import type { Item } from './things/load'
import type { Reach, Spot } from './weld/seam'

/* A pull this long is meant to go on: he follows what he holds. */
const FOLLOW = { afterS: 0.12, from: 1.15 } as const
/* How far she draws a thing toward the place that would take it. */
const DRAWN = 0.6

/* What he bears: over his head, or held out toward the pointer. */
export class Held {
  item: Item | null = null
  grip = false
  private readonly x = new Soft(0, EAGER)
  private readonly y = new Soft(0, EAGER)

  constructor(private readonly bench: Bench, private readonly spots: HullSpots) {}

  get at(): Spot {
    return { x: this.x.x, y: this.y.x }
  }

  get way(): Spot {
    return { x: this.x.v, y: this.y.v }
  }

  get feet(): number {
    return seenAt(this.bench.here, this.bench.pilot)
  }

  raise(item: Item, x: number, y: number): void {
    const { pilot } = this.bench
    this.item = item
    pilot.laden = true
    this.x.put(x)
    this.y.put(y)
    this.y.v = -40
    if (Math.abs(x - pilot.col) > 3) {
      pilot.turn(x - pilot.col, 0)
    }
  }

  empty(): void {
    this.item = null
    this.grip = false
    this.bench.pilot.laden = false
  }

  /* It follows the pointer as far as his arm goes, and he follows it further. `since`: how long the button is down. */
  step(dt: number, r: Reach, since: number): void {
    const { pilot } = this.bench
    pilot.arms = this.item !== null && !this.grip
    if (this.item === null) {
      return
    }
    const to = this.grip ? this.out(r, since, this.item) : { x: pilot.col, y: this.feet - ARM.over }
    this.x.step(to.x, dt)
    this.y.step(to.y, dt)
  }

  private out(r: Reach, since: number, item: Item): Spot {
    const { pilot, here } = this.bench
    const dx = r.x - pilot.col
    const dy = r.y - this.feet + ARM.breast
    const d = Math.hypot(dx, dy) || 1
    const k = Math.min(1, ARM.reach / d)
    const x = pilot.col + dx * k
    const y = this.feet - ARM.breast + dy * k
    pilot.turn(Math.abs(dx) > 7 ? dx : 0, dy)
    if (r.wx === 0 && r.wy === 0) {
      pilot.goal = d > ARM.reach * FOLLOW.from && since > FOLLOW.afterS ? nearestShallow(here, groundAt(here, r.x, r.y)) : null
    }
    const to = this.spots.takes(item.kind, x, y, ARM.near)
    if (to === null) {
      return { x, y }
    }
    const h = this.spots.at(to)
    return { x: x + (h.x - x) * DRAWN, y: y + (h.y - y) * DRAWN }
  }

  /* Up the ladder it stays over his head. */
  climb(dt: number, up: number): void {
    this.grip = false
    this.x.step(this.bench.pilot.col, dt)
    this.y.step(this.feet - ARM.over + 8 - up, dt)
  }
}
