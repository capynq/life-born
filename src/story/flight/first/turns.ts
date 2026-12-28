import { mix, smooth, turnTo } from '../../base/math'
import { REACH } from '../../touch/touch.constants'
import type { World } from '../../system/storySystem'
import type { Ship, Wish } from '../ship'
import { GENTLE } from '../ship.constants'
import { STOPS } from './first.constants'
import { firstPace, type Guides } from './firstWay'

type Flies = Pick<Ship, 'x' | 'y' | 'vx' | 'vy' | 'heading' | 'turn'> & { field: Pick<Ship['field'], 'vx' | 'vy'> }
type Fins = Pick<Wish, 'swing' | 'lame' | 'side'>

/* Where her nose has to look for W to bring her to that world with the way she has now: what she drifts aside dies away under the engine, and the world itself goes on. Null within its reach. */
export function courseTo(to: World, { x, y, vx, vy, field }: Flies): number | null {
  const [dx, dy] = [to.x - x, to.y - y]
  const off = Math.hypot(dx, dy) - to.r * REACH.first
  if (off <= 0) {
    return null
  }
  const nose = Math.atan2(dy, dx)
  const lasts = Math.min(STOPS.leads, off / firstPace(to, x, y, nose))
  return Math.atan2(dy + (to.vy - field.vy) * lasts - (vy - field.vy) / STOPS.dies, dx + (to.vx - field.vx) * lasts - (vx - field.vx) / STOPS.dies)
}

/* So far she still swings when the key is let go now. */
const swingsOut = (turn: number, dt: number, { swing, lame, side }: Fins): number => (Math.abs(turn) * dt * swing * (turn * side > 0 ? lame : 1)) / (Math.exp(dt * STOPS.settles) - 1)

/* How a turning key turns her until he first stood on a ground: no farther than onto the right course. There she stops until the key is let go; pressed again it turns her on, off the course gently at first. Nothing turns her without a key. */
export class Turns {
  /* The side he turns her to, and for how long already. */
  private side = 0
  private held = 0
  /* In this press she had the course still before her; and it was pressed with her nose about on it, to turn her off. */
  private nears = false
  private gently = false
  /* She stands on the course, and was not turned off it since. */
  stands = false

  /* How much of her turning, and to which side. */
  step(dt: number, asked: number, s: Flies, fins: Fins, guide: Guides | null): number {
    const side = Math.sign(asked)
    if (guide?.learns !== true) {
      this.stands = false
      return asked
    }
    const fresh = side !== this.side
    this.held = fresh ? 0 : this.held + dt
    this.side = side
    if (side !== 0 && this.stands && !fresh) {
      return 0
    }
    const course = guide.first === null ? null : courseTo(guide.first, s)
    if (side === 0) {
      this.stands &&= course !== null && Math.abs(turnTo(s.heading, course)) < STOPS.about
      return 0
    }
    const left = course === null ? 0 : turnTo(s.heading, course) * side
    if (fresh) {
      this.nears = false
      this.gently = course !== null && left <= STOPS.on && left > -STOPS.about
    }
    this.stands = course !== null && this.comes(left - (s.turn * side > 0 ? swingsOut(s.turn, dt, fins) : 0), (Math.abs(s.turn) * dt) / 2)
    return this.stands ? 0 : asked * (this.gently ? mix(GENTLE.from, 1, smooth(0, GENTLE.whole, this.held)) : 1)
  }

  /* So much is left when she has swung out; `half` of what she turns until she is asked again. */
  private comes(left: number, half: number): boolean {
    const was = this.nears
    this.nears ||= left > STOPS.on
    return was && left <= half && left > -STOPS.past
  }
}
