import { BangFx } from '../../render/bangFx'
import { rollOf } from '../../render/bang/bangRoll'
import type { TouchPose } from '../../render/touch/touchScene'
import { SPARK } from '../../render/touch/touchScene.constants'
import { CHARGE_S, DRAWS, FOLLOWS, HINT, HUSH_S, NUDGE_S, PRESS_FROM_S, PRESS_HEARD_S, REACHES } from './touch.constants'

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v))
const ease = (v: number): number => clamp(v) ** 2 * (3 - 2 * clamp(v))

/* The pilot and the Singularity: he follows the pointer, one press has him touch it, then a held breath, and all is drawn in. */
export class TouchState implements TouchPose {
  age = 0
  time: number
  near = 0
  hint = 0
  nudge = 0
  reach = -1
  charge = 0
  hush = 0
  gather = 0
  dark = 0
  /* Where the pointer is from the point, in shares of the view's height; null until it has been seen. */
  pointer: number | null = null
  private speed = 0
  /* Seconds since the press, and since the touch; -1 before. */
  private pressed = -1
  private touched = -1
  private from = 0
  /* Pressed before he can set out. */
  private early = false
  private readonly fx: BangFx

  /* `time`: what the picture's clock shows; `ready`: whether the new universe can come. */
  constructor(time: number, roll: number, readonly calm: boolean, private readonly ready: () => boolean, readonly mouse = false) {
    this.time = time
    const { gatherS, darkS } = rollOf(roll)
    this.fx = new BangFx(gatherS * 1000, darkS * 1000, ready)
  }

  /* She has pressed: he is on his way to the point, or there. */
  get reaching(): boolean {
    return this.pressed >= 0
  }

  /* Something that does nothing here was pressed: what does is shown at once, and shakes. */
  wrong(): void {
    if (!this.reaching && !this.early && this.age >= PRESS_HEARD_S) {
      this.nudge = 1
      this.hint = 1
    }
  }

  press(): boolean {
    if (this.pressed >= 0 || this.age < PRESS_HEARD_S) {
      return false
    }
    if (this.age < PRESS_FROM_S) {
      this.early = true
      return true
    }
    this.pressed = 0
    this.from = this.near
    return true
  }

  /* True once, when all is dark and the Big Bang may come. */
  step(dt: number): boolean {
    this.age += dt
    this.time += dt * (1 - 0.97 * this.hush)
    if (this.early && this.pressed < 0) {
      this.press()
    }
    if (this.pressed < 0) {
      this.follow(dt)
    } else {
      this.goOn(dt)
    }
    this.nudge = Math.max(0, this.nudge - dt / NUDGE_S)
    const waits = this.pressed < 0 && (this.age > HINT.afterS || this.nudge > 0)
    this.hint = clamp(this.hint + (waits ? dt : -dt * 3) / HINT.comesS)
    if (this.touched < 0) {
      return false
    }
    this.touched += dt
    this.charge = this.calm ? 0 : clamp(this.touched / CHARGE_S)
    this.hush = ease(this.touched / (HUSH_S * 0.6))
    const now = this.age * 1000
    if (this.touched >= HUSH_S && this.ready()) {
      this.fx.press(now)
    }
    this.gather = this.fx.gathered(now)
    this.dark += this.gather >= SPARK.from ? dt : 0
    return this.fx.poll(now)
  }

  private follow(dt: number): void {
    const { pull, drag, most, unseen, away } = FOLLOWS
    const wants = this.pointer === null ? unseen : away + (most - away) * (1 - ease((this.pointer - DRAWS.near) / (DRAWS.far - DRAWS.near)))
    this.speed += ((wants - this.near) * pull - this.speed * drag) * dt
    this.near = clamp(this.near + this.speed * dt, 0, 0.95)
  }

  private goOn(dt: number): void {
    this.pressed += dt
    const lasts = REACHES.least + REACHES.whole * (1 - this.from)
    const t = clamp(this.pressed / lasts)
    this.reach = t
    /* He begins with the speed he has and comes to rest at the point. */
    this.near = clamp(this.from + (1 - this.from) * (t * t * (3 - 2 * t)) + this.speed * lasts * t * (1 - t) ** 2, 0, 1)
    if (t >= 1 && this.touched < 0) {
      this.touched = 0
    }
  }
}
