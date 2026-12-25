import { RISE } from '../adrift/adrift.constants'
import { DrySpark } from '../adrift/drySpark'
import { Stream } from '../adrift/stream'
import { clamp, mix, smooth, turnTo } from '../base/math'
import type { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import { Needs } from '../flight/needs'
import { Shade } from '../paint/shade'
import { newPose, paintFlames, ShipPaint } from '../paint/shipPaint'
import { newWear, readWear } from '../paint/shipWear'
import { FALL, THROWN } from './start.constants'

/* The ship before she flies: she falls into the waiting point, and the burst throws her out again, hurt and turning. */
export class Castaway {
  readonly pose = newPose()
  private readonly ship = new ShipPaint()
  private readonly wear = newWear()
  private readonly whole = newWear()
  private readonly shade = new Shade()
  /* The burst has blown her engine out: what carries her, and what the engine says when it is asked. */
  readonly stream: Stream
  readonly spark = new DrySpark()
  private turn = 0

  /* With `calm` she does not spin by herself. */
  constructor(private readonly calm: boolean) {
    this.stream = new Stream(THROWN.way, calm)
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

  /* The burst is so old; keys and a held button turn her a little, and the engine is out. */
  drift(dt: number, age: number, keys: Pick<Input, 'down' | 'held' | 'mx' | 'my'>): void {
    const { pose } = this
    const side = keys.down('KeyD', 'ArrowRight') - keys.down('KeyA', 'ArrowLeft')
    const free = this.calm ? 0 : THROWN.spin * Math.exp(-Math.max(0, age - THROWN.atS) / THROWN.calms) + THROWN.keeps
    const to = side !== 0 || !keys.held ? side : clamp(turnTo(pose.heading, Math.atan2(keys.my - pose.y, keys.mx - pose.x)), -1, 1)
    this.turn += (free + to * THROWN.keys - this.turn) * Math.min(1, dt * (age < 1 ? 20 : 1.6))
    pose.heading += this.turn * dt
    this.spark.step(dt, keys.down('KeyW', 'ArrowUp') + keys.down('ShiftLeft', 'ShiftRight') > 0, pose)
  }

  /* Where she is while the light of the burst thins round her. */
  thrown(s: Screen, age: number, t: number, needs: Needs): void {
    if (age < THROWN.atS) {
      return
    }
    const { pose: p } = this
    const up = clamp((age - THROWN.atS) / THROWN.outS)
    const out = s.h * THROWN.reach * (1 - (1 - up) ** 3) * (1 - smooth(THROWN.backFrom, THROWN.backTo, age))
    const k = s.h / 450
    p.x = s.w / 2 + Math.cos(THROWN.way) * out + Math.sin(t * 0.31) * 5 * k * up
    p.y = s.h / 2 + Math.sin(THROWN.way) * out + Math.sin(t * 0.23 + 1) * 4 * k * up
    p.len = k * mix(mix(THROWN.least, THROWN.large, 1 - (1 - up) ** 2), THROWN.rest, smooth(THROWN.backFrom, THROWN.backTo, age))
    p.light = Math.atan2(s.h / 2 - p.y, s.w / 2 - p.x)
    p.main = 0
    p.shade = this.shade.step(s, p.x, p.y, p.len)
    readWear(this.wear, needs)
    this.stream.paint(s, p.x, p.y, smooth(RISE.from, RISE.to, age))
    this.ship.paint(s, p, this.wear, t)
    this.spark.paint(s, p)
  }
}
