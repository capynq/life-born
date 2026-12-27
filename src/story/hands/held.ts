import { Soft } from '../base/soft'
import { nearestShallow } from '../land/footing'
import { groundAt, seenAt, type Bench } from './bench'
import { ARM, EAGER, GLASS } from './hands.constants'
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
  /* How full the glass is that he scoops with, 0 to 1. */
  full = 1
  private readonly x = new Soft(0, EAGER)
  private readonly y = new Soft(0, EAGER)
  /* Where his boots were a step ago. */
  private boots: Spot = { x: 0, y: 0 }
  /* He steps along her to where the pointer holds it. */
  private steps = false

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

  /* His boots as they are seen, in the air too. */
  private get aloft(): Spot {
    const { pilot } = this.bench
    return { x: pilot.col, y: this.feet - pilot.climb }
  }

  raise(item: Item, x: number, y: number): void {
    const { pilot } = this.bench
    this.item = item
    this.full = 1
    this.boots = this.aloft
    pilot.laden = true
    this.x.put(x)
    this.y.put(y)
    this.y.v = -40
    if (Math.abs(x - pilot.col) > 3) {
      pilot.turn(x - pilot.col, 0)
    }
  }

  /* A glass comes up empty, and is seen to fill. */
  scoop(item: Item, x: number, y: number): void {
    this.raise(item, x, y)
    this.full = 0
  }

  empty(): void {
    this.item = null
    this.grip = this.steps = false
    this.bench.pilot.laden = false
  }

  /* It follows the pointer as far as his arm goes, and he follows it further. `since`: how long the button is down. */
  step(dt: number, r: Reach, since: number): void {
    const { pilot } = this.bench
    this.full = Math.min(1, this.full + dt / GLASS.fills)
    this.boots = this.aloft
    pilot.arms = this.item !== null && !this.grip
    if (this.item === null) {
      return
    }
    const to = this.grip ? this.out(r, since, this.item) : { x: pilot.col, y: this.feet - ARM.over }
    this.x.step(to.x, dt)
    this.y.step(to.y, dt)
  }

  private out(r: Reach, since: number, item: Item): Spot {
    const { pilot } = this.bench
    const dx = r.x - pilot.col
    const dy = r.y - this.feet + ARM.breast
    const d = Math.hypot(dx, dy) || 1
    const k = Math.min(1, ARM.reach / d)
    const x = pilot.col + dx * k
    const y = this.feet - ARM.breast + dy * k
    pilot.turn(Math.abs(dx) > 7 ? dx : 0, dy)
    if (r.wx === 0 && r.wy === 0) {
      this.follows(r, item, since > FOLLOW.afterS ? d : 0)
    }
    const to = this.spots.takes(item.kind, x, y, ARM.near)
    if (to === null) {
      return { x, y }
    }
    const h = this.spots.at(to)
    return { x: x + (h.x - x) * DRAWN, y: y + (h.y - y) * DRAWN }
  }

  /* `d`: how far the pointer is. With the setting on he goes after it anywhere, else only along her, to a place that takes what he holds. */
  private follows(r: Reach, { kind }: Item, d: number): void {
    const { bench: { pilot, here }, spots } = this
    const far = d > ARM.reach * FOLLOW.from
    if (r.walks !== false) {
      pilot.goal = far ? nearestShallow(here, groundAt(here, r.x, r.y)) : null
      return
    }
    const to = far && spots.by ? spots.takes(kind, r.x, r.y, ARM.near) : null
    if (to !== null || this.steps) {
      pilot.goal = to === null ? null : spots.stand(to)
    }
    this.steps = to !== null
  }

  /* The springs have him: it is close in his arms and goes where he goes, whatever the pointer pulled at. */
  ride(dt: number): void {
    this.full = Math.min(1, this.full + dt / GLASS.fills)
    const { x, y, boots } = this
    const now = this.aloft
    this.boots = now
    this.grip = false
    this.bench.pilot.arms = this.item !== null
    x.x += now.x - boots.x
    y.x += now.y - boots.y
    x.step(now.x, dt)
    y.step(now.y - ARM.over, dt)
  }

  /* Up the ladder it stays over his head. */
  climb(dt: number, up: number): void {
    this.grip = false
    this.x.step(this.bench.pilot.col, dt)
    this.y.step(this.feet - ARM.over + 8 - up, dt)
  }
}
