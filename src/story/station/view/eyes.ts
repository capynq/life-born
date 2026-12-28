import { clamp, mix } from '../../base/math'
import type { Plan } from '../plans/plan'
import { WIDE } from '../yard/yard.constants'
import { StationZoom } from '../zoom/stationZoom'
import { EYES, NEAR, ROAMS } from './view.constants'

interface Who { x: number; y: number; inside: boolean; lost: boolean }

const soft = (f: number): number => f * f * (3 - 2 * f)

/* He stands so high over his soles when he steps out of her. */
const TALL = 8

/* What stands in the middle of the picture for one who is somewhere outside. */
const seenBy = ({ x, y }: { x: number; y: number }, at: { x: number; y: number }, sx: number, sy: number): { x: number; y: number } => ({ x: clamp(x, at.x - sx, at.x + sx), y: clamp(y, at.y - sy, at.y + sy) })

/* Where he is as he steps out of her, and what is in the middle of the picture then. */
export const seenAt = ({ out, sole }: Plan['dock']): { x: number; y: number } => ({ x: out, y: sole - TALL })
export const seenFirst = ({ eyes, dock }: Pick<Plan, 'eyes' | 'dock'>, w: number, h: number): { x: number; y: number } => seenBy(eyes, seenAt(dock), w * EYES.side, h * EYES.up)

/* From where one sees the station: from afar outside, twice as near inside, and as near as the wheel has it. */
export class Eyes {
  /* What stands in the middle of the picture. */
  x: number
  y: number
  z = 1
  /* How far one has come in, 0 to 1. */
  private near = 0
  private come = 0
  /* How far one has gone back to see all of it, and what for. */
  private back = 0
  private readonly wide = { x: 0, y: 0 }
  /* From where one saw it first. */
  private readonly first: { x: number; y: number }
  private readonly out: { x: number; y: number }
  private readonly within: { x: number; y: number }

  /* `calm`: it goes from the one to the other at a stroke. */
  constructor(private readonly home: Pick<Plan, 'eyes' | 'near' | 'dock' | 'rests'>, private readonly calm: boolean, readonly zoom = new StationZoom(home, calm), private readonly thrown: { readonly jog: { x: number; y: number } } | null = null) {
    this.out = { ...home.eyes }
    this.first = { ...home.eyes }
    this.within = { ...home.near }
    this.x = home.eyes.x
    this.y = home.eyes.y
  }

  /* How far the view has gone from its first place. */
  get gone(): { x: number; y: number } {
    return { x: this.x - this.first.x, y: this.y - this.first.y }
  }

  /* On its way into a room or out of it, or to and from what leaves. */
  get between(): boolean {
    return [this.near, this.back].some((k) => k > 0 && k < 1)
  }

  /* All at once, for one who starts there. */
  begin(who: Who, w: number, h: number): void {
    Object.assign(this.first, seenFirst(this.home, w, h))
    Object.assign(this.out, this.first)
    this.back = 0
    this.near = who.inside ? 1 : 0
    this.stand(who, w, h)
  }

  /* She lies there and nobody is out: seen as by him who is about to step out of her. */
  stand(who: Who, w: number, h: number): void {
    const { out } = this
    Object.assign(out, seenBy(this.home.eyes, who, ...this.freely(who, w, h)))
    this.step(0, who, w, h)
  }

  /* `all`: what one goes back for, to see it whole. */
  step(dt: number, who: Who, w: number, h: number, all: { x: number; y: number } | null = null): void {
    this.near = clamp(this.near + (who.inside ? dt : -dt) / NEAR.overS)
    this.come = !this.calm ? soft(this.near) : this.near === 0 || this.near === 1 ? this.near : this.come
    const f = this.come
    this.z = this.zoom.seen(f)
    const { out, within, home: { eyes, near } } = this
    const [sx, sy] = who.lost ? [0, 0] : this.freely(who, w, h)
    const k = 1 - Math.exp(-dt * (who.lost ? EYES.lost : EYES.eager))
    const to = seenBy(eyes, who, sx, sy)
    out.x += (to.x - out.x) * k
    out.y += (to.y - out.y) * k
    if (who.inside) {
      const q = 1 - Math.exp(-dt * NEAR.eager)
      within.x += (mix(near.x, who.x, NEAR.follow) - within.x) * q
      /* Up or down a shaft it goes with him. */
      const high = (h / NEAR.z) * NEAR.keeps
      within.y += (clamp(mix(near.y, who.y, 0.2), who.y - high, who.y + high) - within.y) * q
    }
    const { z } = this.zoom
    if (z > 1 && !who.lost) {
      Object.assign(out, seenBy(out, who, (w * EYES.keeps) / z, (h * EYES.keeps) / z))
    }
    const close = StationZoom.close(this.z, this.zoom.least)
    this.x = mix(eyes.x, mix(out.x, within.x, f), close)
    this.y = mix(eyes.y, mix(out.y, within.y, f), close)
    this.goesBack(dt, all)
  }

  /* How far from the middle of the picture he may be: the nearer he is seen, the less. */
  private freely(who: Who, w: number, h: number): [number, number] {
    const { dock, rests } = this.home
    const f = rests === undefined ? 0 : soft(clamp((Math.abs(who.x - dock.out) - ROAMS.from) / ROAMS.over))
    const less = Math.max(1, this.zoom.z) ** 2
    return [(w * mix(EYES.side, ROAMS.side, f)) / less, (h * mix(EYES.up, ROAMS.up, f)) / less]
  }

  private goesBack(dt: number, all: { x: number; y: number } | null): void {
    this.back = this.calm ? Number(all !== null) : clamp(this.back + (all === null ? -dt : dt) * WIDE.eager)
    if (all !== null) {
      Object.assign(this.wide, all)
    }
    if (this.back > 0) {
      const f = soft(this.back)
      this.x = mix(this.x, this.wide.x, f)
      this.y = mix(this.y, this.wide.y, f)
      this.z = f >= 1 ? WIDE.z : Math.exp(mix(Math.log(this.z), Math.log(WIDE.z), f))
    }
  }

  /* Whether a thing of the size `r` there is in the picture, or nearly. */
  sees(x: number, y: number, r: number, w: number, h: number): boolean {
    const [wide, high] = [w / 2 / this.z, h / 2 / this.z]
    return Math.abs(x - this.x) < wide + r + EYES.rim && Math.abs(y - this.y) < high + r + EYES.rim
  }

  /* The station's place at the picture's left and upper edge, on whole cells of the picture. */
  left(w: number): number {
    return Math.round((this.x + (this.thrown?.jog.x ?? 0) - w / 2 / this.z) * this.z) / this.z
  }

  top(h: number): number {
    return Math.round((this.y + (this.thrown?.jog.y ?? 0) - h / 2 / this.z) * this.z) / this.z
  }
}
