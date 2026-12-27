import { hash, smooth, TAU } from '../../base/math'
import type { Input } from '../../flight/input'
import { toward } from '../../hands/weld/seam'
import type { Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import { answerOf, type Rim } from './rim'
import { RIM, TORCH } from './yard.constants'
import { KEYS } from '../../flight/keys.constants'

export interface Spark { x: number; y: number; vx: number; vy: number; left: number }

/* He welds: as long as he holds on, the flame goes along the gap by itself, sooner where his hand leads it, and he floats beside it on his cord. */
export class Weld {
  /* Where the flame is, and whether it follows the mouse; null while it is out. */
  flame: (Spot & { mouse: boolean; hot: boolean; hand: Spot; led: number }) | null = null
  /* Where he stood, and his cord is made fast. */
  from: Spot | null = null
  readonly sparks: Spark[] = []
  private idle = 0
  private back = 0
  private due = 0
  private n = 0

  /* He is off his feet for it. */
  get busy(): boolean {
    return this.from !== null
  }

  static reaches = (rim: Rim, w: Walker): boolean => Math.hypot(rim.middle.x - w.middle.x, rim.middle.y - w.middle.y) < TORCH.reach

  light(rim: Rim, w: Walker, mouse: Spot | null): void {
    const from = mouse ?? w.body
    const at = rim.end(from.x, from.y)
    this.flame = { x: at.x, y: at.y, mouse: mouse !== null, hot: false, hand: { x: from.x, y: from.y }, led: 0 }
    this.from ??= { x: w.body.x, y: w.body.y }
    w.stop()
  }

  /* `at`: where the pointer is. True in the step the gap is closed all round. */
  step(dt: number, input: Input, rim: Rim | null, w: Walker, at: Spot): boolean {
    this.fall(dt)
    const { flame } = this
    const key = input.down(KEYS.tool[0]) === 1
    /* Button or key, whichever is still down, keeps it burning; one that walks him only what it lit itself. */
    const down = input.mouse ? (flame?.mouse === true ? input.held : key) : input.grips || key
    if (flame !== null && (rim === null || rim.left === 0 || !down)) {
      this.flame = null
      this.idle = 0
      this.back = 0
    } else if (flame !== null && rim !== null) {
      this.lead(dt, flame, rim, at)
      flame.hot = answerOf(rim, 'heat', flame)
      this.throw(dt, flame, rim)
      this.beside(dt, flame, rim, w)
      return rim.left === 0
    }
    this.home(dt, w)
    return false
  }

  private lead(dt: number, flame: NonNullable<Weld['flame']>, rim: Rim, at: Spot): void {
    flame.led -= dt
    if (flame.mouse && Math.hypot(at.x - flame.hand.x, at.y - flame.hand.y) > TORCH.stirs) {
      flame.hand = { x: at.x, y: at.y }
      flame.led = TORCH.led
    }
    const near = rim.nearest(at.x, at.y, true)
    const led = flame.led > 0 && Math.hypot(near.x - at.x, near.y - at.y) < RIM.snap
    Object.assign(flame, led ? toward(flame, near, TORCH.hand * dt) : rim.onward(flame, (rim.way.length / TORCH.takes) * dt))
  }

  private beside(dt: number, flame: Spot, rim: Rim, w: Walker): void {
    const side = flame.x < rim.middle.x ? 1 : -1
    const k = 1 - Math.exp(-dt * TORCH.eager)
    const b = w.body
    Object.assign(b, { mode: 'air', vx: 0, vy: 0, x: b.x + (flame.x + side * TORCH.side - b.x) * k, y: b.y + (flame.y + TORCH.over - b.y) * k })
    w.left = flame.x < b.x
    w.right(dt * 6)
  }

  /* When his hands rest his cord draws him back to where he stood. */
  private home(dt: number, w: Walker): void {
    const { from } = this
    if (from === null) {
      return
    }
    /* One whom the flame never drew off his spot is free at once. */
    if (w.body.x === from.x && w.body.y === from.y) {
      this.from = null
      return
    }
    this.idle += dt
    if (this.idle < TORCH.idles) {
      return
    }
    this.back += dt / TORCH.back
    const f = smooth(0, 1, this.back)
    w.body.x += (from.x - w.body.x) * f
    w.body.y += (from.y - w.body.y) * f
    if (this.back >= 1) {
      w.put(from.x, from.y)
      this.from = null
    }
  }

  private throw(dt: number, flame: Spot & { hot: boolean }, rim: Rim): void {
    const near = rim.nearest(flame.x, flame.y)
    this.due += Math.hypot(near.x - flame.x, near.y - flame.y) < RIM.melt + 1 ? dt * TORCH.sparks * (flame.hot ? 1 : 0.4) : 0
    for (; this.due >= 1; this.due--) {
      const a = hash(this.n, 81) * TAU
      const v = 12 + 30 * hash(this.n, 82)
      this.sparks.push({ x: flame.x, y: flame.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14, left: 0.35 + 0.6 * hash(this.n++, 84) })
    }
  }

  private fall(dt: number): void {
    for (const k of this.sparks) {
      k.vy += 42 * dt
      k.x += k.vx * dt
      k.y += k.vy * dt
      k.left -= dt
    }
    const old = this.sparks.findIndex((k) => k.left > 0)
    this.sparks.splice(0, old < 0 ? this.sparks.length : old)
  }
}
