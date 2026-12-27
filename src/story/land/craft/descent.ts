import { clamp, hash, mix, smooth, TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Here } from '../here'
import { FACE, FALL, HOP, SOFTLY } from '../land.constants'
import type { Fall, LandPorts } from '../ports'
import type { Rim } from '../view/sky/clouds'
import { VEIL } from '../view/sky/clouds.constants'
import { paintAir, paintFace } from '../view/face'
import { horizonAt, keepIn } from './horizon'
import type { Shuttle } from './shuttle'

/* The way between space and the ground, one movement without a cut: `q` runs from 0 out there to 1 over the ground. With `calm` nothing swells or rushes by: it grows dark over the one and light over the other. */
export class Descent {
  q = 0
  /* How dark it is before the picture changes, 0 to 1. */
  dusk = 0
  /* The place of the disc she comes down on, and the one she hung over when she began or hangs over when she is out. */
  private at = { u: 0, v: 0 }
  private from = { u: 0, v: 0 }
  /* Where the ground turned out to lie: `at` goes there little by little. */
  private to = { u: 0, v: 0 }
  /* How she still slid over the disc when she was sent down, in its radii a second, and what is left of that, 1 to 0. */
  private slide = { u: 0, v: 0 }
  rush = 0
  private rest = { x: 0, y: 0 }
  /* She goes from one place to another of the same world, and the cloud below her hides the change. */
  hops = false
  /* How far the cloud has closed below her for that, and how hot the air is about her, 0 to 1: neither comes nor goes at once. */
  shut = 0
  hot = 0
  /* How far the cloud has run by below her, and how fast it does. */
  readonly ran = { x: 0, y: 0 }
  private pace = { x: 0, y: 0 }
  private glides = 0
  private left = { x: 0, y: 0 }
  /* The picture without what lies before the disc, while that passes. */
  private bare = new Uint32Array(0)

  constructor(private readonly calm: boolean) {}

  begin(fall: Fall, at: { u: number; v: number }): void {
    this.q = 0
    this.dusk = 0
    this.hops = false
    this.shut = 0
    this.hot = 0
    this.rush = 1
    this.pace = { x: 0, y: 0 }
    this.at = at
    this.to = at
    this.from = { u: (fall.ship.x - fall.world.x) / fall.world.r, v: (fall.ship.y - fall.world.y) / fall.world.r }
    this.slide = { u: fall.slide.x / fall.world.r, v: fall.slide.y / fall.world.r }
  }

  /* The ground turned out to lie elsewhere: a sea has only its shore. */
  aim(at: { u: number; v: number }): void {
    this.to = at
    if (this.hops) {
      this.at = at
      this.from = at
    }
  }

  /* The place of the disc she hangs over once she is out. */
  get over(): { u: number; v: number } {
    return this.from
  }

  /* What must not happen from one frame to the next. */
  private ease(dt: number, sinks: boolean): void {
    this.shut = clamp(this.shut + (this.hops ? dt : -dt) / SOFTLY.shut)
    this.hot = clamp(this.hot + (sinks && !this.hops ? dt : -dt) / SOFTLY.hot)
    this.rush *= Math.exp(-dt * SOFTLY.stops)
    const { at, to, from, slide } = this
    const near = sinks ? 1 - Math.exp(-dt * SOFTLY.aims) : 0
    this.at = { u: mix(at.u, to.u, near), v: mix(at.v, to.v, near) }
    if (sinks && !this.hops) {
      this.from = { u: from.u + slide.u * this.rush * dt, v: from.v + slide.v * this.rush * dt }
    }
  }

  /* She waits high up, still sinking a little, until the land is there. */
  sink(dt: number, ready: boolean): void {
    const { q } = this
    if (this.calm) {
      this.ease(dt, true)
      this.dusk = ready ? Math.min(1, this.dusk + dt / FALL.dusk) : this.hops ? 1 : 0
      this.q = ready && this.dusk >= 1 ? 1 : 0
      this.hops &&= this.q < 1
      return
    }
    this.run(dt, 0)
    this.hops &&= q < HOP.free
    this.ease(dt, true)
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
    this.ease(dt, false)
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
    this.ease(dt, false)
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
    this.at = this.to
    this.from = this.to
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
    keepIn(v, here.ground, w, h)
  }

  paint(p: Screen, here: Here, fall: Fall, { face, behind, before }: Pick<LandPorts, 'face' | 'behind' | 'before'>, nowS: number): Rim {
    const e = smooth(0, 0.45, this.q)
    const open = 1 - this.shut
    const place = { u: mix(this.from.u, this.at.u, e) * open, v: mix(this.from.v, this.at.v, e) * open }
    const { x, y, r } = horizonAt(this.q, fall.world.r, here.view, place, p)
    /* Asked for first: the worker makes one at a time. */
    const sheet = face(sheetFor(r, fall.world.r), nowS)
    if (Math.hypot(Math.max(x, p.w - x), Math.max(y, p.h - y)) > r) {
      behind(p, x, y, r, nowS)
      paintAir(p, x, y, r, fall.air, fall.glow)
    }
    if (sheet !== null) {
      paintFace(p, sheet, x, y, r, 1)
    }
    const left = 1 - smooth(FACE.parts, VEIL.close, this.q)
    if (left > 0) {
      this.keep(p, left)
      before(p, x, y, r, nowS)
      this.thin(p, left)
    }
    return { x, y, r }
  }

  private keep({ px32 }: Screen, left: number): void {
    if (left < 1) {
      if (this.bare.length !== px32.length) {
        this.bare = new Uint32Array(px32.length)
      }
      this.bare.set(px32)
    }
  }

  /* Only so much is left of what was painted since `keep`. */
  private thin({ px32 }: Screen, left: number): void {
    if (left < 1) {
      const { bare } = this
      const much = Math.round(left * 256)
      for (let k = 0; k < px32.length; k++) {
        if (px32[k] !== bare[k]) {
          px32[k] = mixed(bare[k], px32[k], much)
        }
      }
    }
  }
}

/* The picture for a disc of radius `r` that began with `from`: one much larger than it is seen would lose its fine grain, and at first and at last it is the flight's own. */
const sheetFor = (r: number, from: number): number => Math.min(FACE.most, from * FACE.step ** Math.max(0, Math.ceil(Math.log(r / from / FACE.slack) / Math.log(FACE.step))))

/* `much` of 256 parts of colour `b` over `a`. */
function mixed(a: number, b: number, much: number): number {
  const of = (by: number): number => ((((a >>> by) & 255) * (256 - much) + ((b >>> by) & 255) * much) >> 8) << by
  return (0xff000000 | of(16) | of(8) | of(0)) >>> 0
}

/* A shudder in cells, for a blow of so much, at time `t`. */
export const jolt = (much: number, t: number): { x: number; y: number } => ({ x: Math.sin(t * 41) * 3 * much, y: Math.sin(t * 53 + hash(1) * TAU) * 5 * much })
