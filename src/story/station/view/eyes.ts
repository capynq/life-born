import { clamp, mix } from '../../base/math'
import type { Plan } from '../plans/plan'
import { WIDE } from '../yard/yard.constants'
import { EYES, NEAR, ROAMS } from './view.constants'

interface Who { x: number; y: number; inside: boolean; lost: boolean }

const soft = (f: number): number => f * f * (3 - 2 * f)

/* He stands so high over his soles when he steps out of her. */
const TALL = 8

/* What stands in the middle of the picture for one who is somewhere outside. */
const seenBy = ({ x, y }: { x: number; y: number }, at: { x: number; y: number }, sx: number, sy: number): { x: number; y: number } => ({ x: clamp(x, at.x - sx, at.x + sx), y: clamp(y, at.y - sy, at.y + sy) })

/* And as he steps out of her. */
export const seenFirst = ({ eyes, dock }: Pick<Plan, 'eyes' | 'dock'>, w: number, h: number): { x: number; y: number } => seenBy(eyes, { x: dock.out, y: dock.sole - TALL }, w * EYES.side, h * EYES.up)

/* From where one sees the station: from afar outside, twice as near inside. */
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
  constructor(private readonly home: Pick<Plan, 'eyes' | 'near' | 'dock' | 'rests'>, private readonly calm: boolean) {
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

  /* All at once, for one who starts there. */
  begin(who: Who, w: number, h: number): void {
    Object.assign(this.first, seenFirst(this.home, w, h))
    Object.assign(this.out, this.first)
    this.back = 0
    this.near = who.inside ? 1 : 0
    this.step(0, who, w, h)
  }

  /* `all`: what one goes back for, to see it whole. */
  step(dt: number, who: Who, w: number, h: number, all: { x: number; y: number } | null = null): void {
    this.near = clamp(this.near + (who.inside ? dt : -dt) / NEAR.overS)
    this.come = !this.calm ? soft(this.near) : this.near === 0 || this.near === 1 ? this.near : this.come
    const f = this.come
    this.z = NEAR.z ** f
    const { out, within, home: { eyes, near } } = this
    const [sx, sy] = who.lost ? [0, 0] : this.freely(who, w, h)
    const k = 1 - Math.exp(-dt * (who.lost ? EYES.lost : EYES.eager))
    const to = seenBy(eyes, who, sx, sy)
    out.x += (to.x - out.x) * k
    out.y += (to.y - out.y) * k
    if (who.inside) {
      const q = 1 - Math.exp(-dt * NEAR.eager)
      within.x += (mix(near.x, who.x, NEAR.follow) - within.x) * q
      within.y += (mix(near.y, who.y, 0.2) - within.y) * q
    }
    this.x = mix(out.x, within.x, f)
    this.y = mix(out.y, within.y, f)
    this.goesBack(dt, all)
  }

  /* How far from the middle of the picture he may be. */
  private freely(who: Who, w: number, h: number): [number, number] {
    const { dock, rests } = this.home
    const f = rests === undefined ? 0 : soft(clamp((Math.abs(who.x - dock.out) - ROAMS.from) / ROAMS.over))
    return [w * mix(EYES.side, ROAMS.side, f), h * mix(EYES.up, ROAMS.up, f)]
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

  /* The station's place at the picture's left and upper edge, on whole cells of the picture. */
  left(w: number): number {
    return Math.round((this.x - w / 2 / this.z) * this.z) / this.z
  }

  top(h: number): number {
    return Math.round((this.y - h / 2 / this.z) * this.z) / this.z
  }
}
