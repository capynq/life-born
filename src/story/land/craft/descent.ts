import { hash, mix, smooth, TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Sheet } from '../../globes/globeClient'
import type { Here } from '../here'
import { FACE, FALL, HOP } from '../land.constants'
import type { Fall, LandPorts } from '../ports'
import type { Rim } from '../view/sky/clouds'
import { paintAir, paintFace } from '../view/face'
import type { Shuttle } from './shuttle'

/* The way between space and the ground, one movement without a cut: `q` runs from 0 out there to 1 over the ground. With `calm` nothing swells or rushes by: it grows dark over the one and light over the other. */
export class Descent {
  q = 0
  /* How dark it is before the picture changes, 0 to 1. */
  dusk = 0
  /* The place of the disc she comes down on, and the one she hung over when she began or hangs over when she is out. */
  private at = { u: 0, v: 0 }
  private from = { u: 0, v: 0 }
  private rest = { x: 0, y: 0 }
  /* She goes from one place to another of the same world, and the cloud below her hides the change. */
  hops = false
  /* How far the cloud has run by below her, and how fast it does. */
  readonly ran = { x: 0, y: 0 }
  private pace = { x: 0, y: 0 }
  private glides = 0
  private left = { x: 0, y: 0 }

  constructor(private readonly calm: boolean) {}

  begin(fall: Fall, at: { u: number; v: number }): void {
    this.q = 0
    this.dusk = 0
    this.hops = false
    this.pace = { x: 0, y: 0 }
    this.at = at
    this.from = { u: (fall.ship.x - fall.world.x) / fall.world.r, v: (fall.ship.y - fall.world.y) / fall.world.r }
  }

  /* The ground turned out to lie elsewhere: a sea has only its shore. */
  aim(at: { u: number; v: number }): void {
    this.at = at
  }

  get over(): { u: number; v: number } {
    return this.at
  }

  /* She waits high up, still sinking a little, until the land is there. */
  sink(dt: number, ready: boolean): void {
    const { q } = this
    if (this.calm) {
      this.dusk = ready ? Math.min(1, this.dusk + dt / FALL.dusk) : this.hops ? 1 : 0
      this.q = ready && this.dusk >= 1 ? 1 : 0
      this.hops &&= this.q < 1
      return
    }
    this.run(dt, 0)
    this.hops &&= q < HOP.free
    const pace = FALL.down * (1 - 0.62 * smooth(0.72, 1, q)) * mix(0.25, 1, smooth(0, 0.14, q))
    this.q = Math.min(ready ? 1 : Math.max(q, FALL.wait), q + dt * pace)
  }

  /* The cloud runs by, against the way she goes; it comes to that and to rest again little by little. */
  private run(dt: number, share: number, way = { x: 0, y: 0 }): void {
    const ease = 1 - Math.exp(-dt * HOP.slows)
    this.pace.x += (way.x * share * HOP.fast - this.pace.x) * ease
    this.pace.y += (way.y * share * HOP.fast - this.pace.y) * ease
    this.ran.x += this.pace.x * dt
    this.ran.y += this.pace.y * dt
  }

  /* Up over the cloud and along it, `way` being where to; true when she may come down at another place. */
  cross(dt: number, way: { x: number; y: number }): boolean {
    this.hops = true
    if (this.calm) {
      this.dusk = Math.min(1, this.dusk + dt / FALL.dusk)
      return this.dusk >= 1
    }
    this.climb(dt, HOP.over)
    this.run(dt, smooth(1, HOP.over, this.q), way)
    this.glides = this.q > HOP.over ? 0 : this.glides + dt
    return this.glides > HOP.glide
  }

  private climb(dt: number, most: number): void {
    this.q = Math.max(most, this.q - dt * mix(0.1, FALL.up, smooth(1.05, 0.8, this.q)))
  }

  /* True when she is out. */
  rise(dt: number): boolean {
    this.hops = false
    if (this.calm) {
      this.dusk += dt / FALL.dusk
      return this.dusk >= 1
    }
    this.climb(dt, 0)
    this.run(dt, 0)
    return this.q <= 0
  }

  /* From here on the way leads up, out over the place she stood on. */
  lift(here: Here, ship: Shuttle): void {
    this.from = this.at
    this.rest = { x: here.x(ship.col), y: here.flat(ship.row) }
    this.left = this.rest
  }

  /* The place itself is what stays in the eye all the way. */
  look(here: Here, ship: Shuttle, fall: Fall, w: number, h: number, down: boolean): void {
    const mid = { x: Math.round(w / 2), y: Math.round(h / 2) + FALL.rest }
    const over = 1 - smooth(HOP.over, 1, this.q)
    if (down) {
      this.rest = mid
    } else if (this.hops) {
      this.rest = { x: mix(this.left.x, mid.x, over), y: mix(this.left.y, mid.y, over) }
    }
    const e = smooth(0, 0.7, this.q)
    const v = here.view
    v.cx = ship.col
    v.cy = ship.row
    v.sx = mix(fall.ship.x, this.rest.x, e)
    v.sy = mix(fall.ship.y, this.rest.y, e)
    v.z = Math.exp(Math.log(FACE.far) * (1 - smooth(0.4, 1, this.q)))
  }

  paint(p: Screen, here: Here, fall: Fall, sheet: Sheet | null, behind: LandPorts['behind'], nowS: number): Rim {
    const e = smooth(0, 0.45, this.q)
    const r = fall.world.r * Math.exp(Math.log(FACE.deep / fall.world.r) * smooth(0, 0.68, this.q))
    const x = here.view.sx - (this.hops ? 0 : mix(this.from.u, this.at.u, e) * r)
    const y = here.view.sy - (this.hops ? 0 : mix(this.from.v, this.at.v, e) * r)
    if (Math.hypot(Math.max(x, p.w - x), Math.max(y, p.h - y)) > r) {
      behind(p, x, y, r, nowS)
      paintAir(p, x, y, r, fall.air, 0.32)
    }
    if (sheet !== null) {
      paintFace(p, sheet, x, y, r, 1)
    }
    return { x, y, r }
  }
}

/* A shudder in cells, for a blow of so much, at time `t`. */
export const jolt = (much: number, t: number): { x: number; y: number } => ({ x: Math.sin(t * 41) * 3 * much, y: Math.sin(t * 53 + hash(1) * TAU) * 5 * much })
