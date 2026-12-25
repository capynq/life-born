import { DrySpark } from '../adrift/drySpark'
import { BAYER, clamp, mix, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { Needs } from '../flight/needs'
import { newPose, paintFlames, ShipPaint } from '../paint/shipPaint'
import { newWear, readWear } from '../paint/shipWear'
import { TUMBLE } from './near/near.constants'
import { NearShip, type Stand } from './near/nearShip'
import { DETAIL, FALL, THROWN } from './start.constants'

/* What the hand does with her: where the pointer is on the picture, -1 to 1, which way the keys turn her, and whether her engine is asked. */
export interface Asked {
  x: number
  y: number
  side: number
  engine: boolean
}

/* So far from her middle there may be something of her, in her lengths. */
const ROOM = 0.95

/* The ship before she flies: she falls into the waiting point, and the burst throws her out again, hurt and turning. From near she is a body in space; as the view draws back she becomes the small ship one flies. */
export class Castaway {
  readonly pose = newPose()
  readonly near: NearShip
  readonly spark = new DrySpark()
  private readonly ship = new ShipPaint()
  private readonly wear = newWear()
  private readonly whole = newWear()
  private baked = false
  private detail = 0
  private under = new Uint32Array(0)
  private large = new Uint32Array(0)

  /* With `calm` she does not spin by herself. */
  constructor(calm: boolean) {
    this.near = new NearShip(calm)
  }

  /* A little of her a frame, until she can be seen from near. */
  bake(needs: Needs): void {
    this.baked = this.baked || this.near.bake(needs)
  }

  /* `t` seconds after the menu gave way; false once the point has her. `cell`: the menu's picture had its own. */
  fall(s: Screen, t: number, cell: number): boolean {
    const f = clamp((t - FALL.waitS) / FALL.lastsS)
    if (f >= 1) {
      return false
    }
    const e = f * f * (0.4 + 0.6 * f)
    const { pose: p } = this
    const x = s.w * FALL.x
    const y = s.h * FALL.y
    const a = Math.atan2(y, x) + e * FALL.swirl
    const out = Math.hypot(x, y) * (1 - e)
    p.x = s.w / 2 + Math.cos(a) * out
    p.y = s.h / 2 + Math.sin(a) * out
    p.heading = FALL.heading - e * (Math.PI - 0.4)
    p.len = Math.max(1, (FALL.length / cell) * Math.pow(1 - e, 0.8))
    p.light = Math.atan2(s.h / 2 - p.y, s.w / 2 - p.x)
    p.main = 1 - f
    p.shade = 0
    paintFlames(s, p, this.whole, t)
    this.ship.paint(s, p, this.whole, t)
    return true
  }

  /* The burst lets go of her. */
  thrown(): void {
    this.near.spin = TUMBLE.first
  }

  /* `loose` 1 to 0: how much of her tumbling the hands have not yet taken back. */
  step(dt: number, { x, y, side, engine }: Asked, loose: number): void {
    const { near, pose } = this
    near.loose = loose
    near.step(dt, x, y, side * THROWN.turn)
    pose.heading = near.heading
    this.spark.step(dt, engine, pose)
  }

  /* How far the view is off its middle to have her window there, the nearer the more. */
  asideFor(len: number, share: number): { x: number; y: number } {
    const at = this.near.windowAt(len / 2)
    return { x: at.x * share, y: at.y * share }
  }

  paint(s: Screen, dt: number, t: number, stand: Stand, needs: Needs): void {
    const { pose: p } = this
    p.x = stand.x
    p.y = stand.y
    p.len = stand.len
    p.light = stand.light
    p.main = 0
    p.shade = 0
    readWear(this.wear, needs)
    const to = this.baked ? smooth(DETAIL.from, DETAIL.to, (stand.len * 450) / s.h) : 0
    this.detail = clamp(this.detail + clamp(to - this.detail, -dt * DETAIL.eager, dt * DETAIL.eager))
    if (this.detail >= 1) {
      this.near.paint(s, stand)
    } else if (this.detail <= 0) {
      this.ship.paint(s, p, this.wear, t)
    } else {
      this.both(s, t, stand)
    }
    this.spark.paint(s, p)
  }

  /* Going over from one to the other, each cell has either her near picture or her small one. */
  private both(s: Screen, t: number, stand: Stand): void {
    const r = stand.len * ROOM + 4
    const x0 = clamp(Math.floor(stand.x - r), 0, s.w)
    const y0 = clamp(Math.floor(stand.y - r), 0, s.h)
    const w = clamp(Math.ceil(stand.x + r), 0, s.w) - x0
    const h = clamp(Math.ceil(stand.y + r), 0, s.h) - y0
    if (w <= 0 || h <= 0) {
      return
    }
    if (this.under.length < w * h) {
      this.under = new Uint32Array(w * h)
      this.large = new Uint32Array(w * h)
    }
    const { under, large } = this
    const row = (j: number): number => (y0 + j) * s.w + x0
    for (let j = 0; j < h; j++) {
      under.set(s.px32.subarray(row(j), row(j) + w), j * w)
    }
    this.near.paint(s, stand)
    for (let j = 0; j < h; j++) {
      large.set(s.px32.subarray(row(j), row(j) + w), j * w)
      s.px32.set(under.subarray(j * w, j * w + w), row(j))
    }
    this.ship.paint(s, this.pose, this.wear, t)
    for (let j = 0; j < h; j++) {
      const o = row(j)
      for (let i = 0; i < w; i++) {
        if (BAYER[((y0 + j) & 3) * 4 + ((x0 + i) & 3)] < this.detail) {
          s.px32[o + i] = large[j * w + i]
        }
      }
    }
  }
}

/* Where the burst has thrown her to by now, in shares of the picture's height from its middle, and how large she has come, 0 to 1. */
export function flungTo(since: number): { out: number; grown: number } {
  const up = clamp((since - THROWN.atS) / THROWN.outS)
  return { out: THROWN.reach * mix(0, 1, 1 - (1 - up) ** 3) * (1 - smooth(THROWN.backFrom, THROWN.backTo, since)), grown: 1 - (1 - up) ** 2 }
}
