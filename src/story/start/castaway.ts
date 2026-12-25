import { SHIP_LIES } from '../../render/touch/touchScene.constants'
import { DrySpark } from '../adrift/drySpark'
import { BAYER, clamp, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { Needs } from '../flight/needs'
import { newPose, ShipPaint } from '../paint/shipPaint'
import { newWear, readWear } from '../paint/shipWear'
import { TUMBLE } from './near/near.constants'
import { NearShip, type Stand } from './near/nearShip'
import { DETAIL, THROWN } from './start.constants'

/* What the hand does with her: where the pointer is on the picture, -1 to 1, which way the keys turn her, and whether her engine is asked. */
export interface Asked {
  x: number
  y: number
  side: number
  engine: boolean
}

/* So far from her middle there may be something of her, in her lengths. */
const ROOM = 0.95

/* The ship before she flies: the burst throws her, hurt and turning. From near she is a body in space; as the view draws back she becomes the small ship one flies. */
export class Castaway {
  readonly pose = newPose()
  readonly near: NearShip
  readonly spark = new DrySpark()
  private readonly ship = new ShipPaint()
  private readonly wear = newWear()
  private baked = false
  private detail = 0
  private under = new Uint32Array(0)
  private large = new Uint32Array(0)

  /* With `calm` she does not spin by herself. */
  constructor(calm: boolean) {
    this.near = new NearShip(calm)
  }

  /* A little of her a call; true once she can be seen from near. */
  bake(needs: Needs): boolean {
    this.baked = this.baked || this.near.bake(needs)
    return this.baked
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

/* Where the burst has pushed her to by now from where she lay, in shares of the picture's height from its middle, and how near she has come, 0 to 1. */
export function flungTo(since: number): { x: number; y: number; grown: number } {
  const up = clamp((since - THROWN.atS) / THROWN.outS)
  const out = (1 + THROWN.pushed * (1 - (1 - up) ** 3)) * (1 - smooth(THROWN.backFrom, THROWN.backTo, since))
  return { x: SHIP_LIES.x * out, y: SHIP_LIES.y * out, grown: up * up * (3 - 2 * up) }
}
