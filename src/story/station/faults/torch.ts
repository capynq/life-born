import type { Input } from '../../flight/input'
import { KEYS } from '../../flight/keys.constants'
import { met } from '../../line/wrap'
import type { Flaming } from '../loads/byHand'
import type { Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import { FLAME } from './faults.constants'
import type { Fault } from './faultPlan'
import { crackAt } from './look/fixtures'

/* He has a hold, and both hands for it. */
const FAST = new Set(['stand', 'hold', 'mast'])

/* His torch at what is torn: the flame goes along it as long as the key or the button is down, sooner when his hand leads it, and what is done stays done. */
export class Torch {
  /* Where the flame is just now; null while it is out. */
  flame: Spot | null = null
  /* It is the button that keeps it burning, and not the key. */
  private byHand = false
  /* How much of each is closed, 0 to 1. */
  readonly done = new Map<Fault, number>()

  /* Near enough and in his sight. */
  static sees({ on, middle, body }: Walker, { at }: Fault, far: number): boolean {
    return FAST.has(body.mode) && Math.hypot(at.x - middle.x, at.y - middle.y) < far && met((x, y) => on.hard(x, y), middle, at) === null
  }

  /* What is closed in this step, or null. `at`: what he could put his flame to. */
  step(dt: number, input: Input, at: Fault | null, hand: Flaming = { pressed: false, down: false }): Fault | null {
    const key = input.down(KEYS.tool[0]) === 1
    if (at !== null && this.flame === null && (hand.pressed || input.took(KEYS.tool[0]))) {
      this.flame = at.at
    }
    this.byHand = hand.down
    if (at === null || !(hand.down || key)) {
      this.flame = null
    }
    if (this.flame === null || at === null) {
      return null
    }
    const led = this.byHand ? 1 : input.down(...KEYS.right) + input.down(...KEYS.left) + input.down(...KEYS.ahead) + input.down(...KEYS.astern)
    const f = (this.done.get(at) ?? 0) + (dt * (led > 0 ? FLAME.eager : 1)) / (at.is === 'cable' ? FLAME.cable : FLAME.air)
    this.done.set(at, f)
    const along = at.is === 'cable' ? { x: 0, y: f * 5 - 2 } : crackAt(f)
    this.flame = { x: at.at.x + along.x, y: at.at.y + along.y }
    if (f < 1) {
      return null
    }
    this.flame = null
    return at
  }
}
