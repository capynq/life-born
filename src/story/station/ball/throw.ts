import type { Input } from '../../flight/input'
import { KEYS } from '../../flight/keys.constants'
import type { Flaming } from '../loads/byHand'
import type { Spot } from '../plans/plan'
import type { Ball } from './ball'
import { THROW } from './ball.constants'

/* What his hands do with the ball while they have it: the pointer aims, his tool's key or the button throws; and led away with the button down, it goes where that is let go. */
export class Throw {
  /* Where it would fly to. */
  readonly to: Spot = { x: 0, y: 0 }
  private from: Spot | null = null
  private down = false
  /* A press would throw it now. */
  aims = false

  constructor(private readonly ball: Ball) {}

  /* `at`: the pointer in the rooms; `left`: he looks that way; `may`: nothing goes before it. True when he has just thrown. */
  step(input: Input, at: Spot, him: Spot, { left, hand, may }: { left: boolean; hand?: Flaming; may: boolean }): boolean {
    const { ball, to } = this
    this.aims = ball.his && may
    if (!ball.his) {
      this.from = null
      this.down = hand?.down === true
      return false
    }
    ball.bears(him, input.leads ? at.x < him.x : left)
    if (input.leads) {
      Object.assign(to, { x: at.x, y: at.y })
    } else {
      Object.assign(to, { x: ball.x + (left ? -1 : 1) * THROW.bare, y: ball.y + THROW.up * THROW.bare })
    }
    const down = hand?.down === true
    this.from ??= { x: at.x, y: at.y }
    const led = this.down && !down && !input.lost && Math.hypot(at.x - this.from.x, at.y - this.from.y) > THROW.still
    this.down = down
    if (!may) {
      this.from = null
      return false
    }
    if (input.took(KEYS.tool[0]) || hand?.any === true || led) {
      ball.throwTo(to)
      this.from = null
      return true
    }
    return false
  }
}
