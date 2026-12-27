import { clamp } from '../base/math'
import type { Input } from '../flight/input'
import { pullOn } from '../leap/pull'
import { still, type Asked, type Walker } from './walk/walker'
import { KEYS } from '../flight/keys.constants'

/* So near his middle a press takes hold of him; so long a button is held to be followed. */
const HIM = 15
const HELD_S = 0.24
const AT_HIM = 7

const FOOTED = new Set(['stand', 'hold', 'mast'])

export interface Spot { x: number; y: number }

/* Keys and mouse, as he understands them. */
export class Hands {
  /* Where the mouse draws him to, while it has him. */
  pull: { x: number; y: number; power: number } | null = null
  /* Taken for this step of time alone: a place that was clicked. */
  clicked: Spot | null = null
  private heldS = 0
  private had = false
  /* Where the button took hold of him, while it has him. */
  private grasp: Spot | null = null
  /* The key up went down while he stood: it is one to leap with, save by a mast, which it climbs. */
  private leaps = false
  private rose = false

  constructor(private readonly input: Input) {}

  forget(): void {
    this.pull = null
    this.clicked = null
    this.grasp = null
    this.had = this.input.held
    this.heldS = 0
    this.input.forget()
  }

  /* `at` is where the pointer stands on the station; `things` lie there to be taken. */
  read(dt: number, at: Spot, w: Walker, things: readonly Spot[] = []): Asked {
    const { input: i } = this
    const a = still()
    a.side = i.down(...KEYS.right) - i.down(...KEYS.left)
    a.up = i.down(...KEYS.ahead) - i.down(...KEYS.astern)
    this.leaps = a.up > 0 && (this.rose ? this.leaps : w.body.mode === 'stand' && !w.on.atFoot(w.body))
    this.rose = a.up > 0
    a.spring = i.down(KEYS.hop[0]) === 1 || this.leaps
    this.clicked = null
    if (i.click()) {
      this.press(at, w, things)
    }
    this.mouse(dt, at, w, a)
    return a
  }

  /* A press takes hold of him, but not where a thing is nearer to it than he is. */
  private press(at: Spot, w: Walker, things: readonly Spot[]): void {
    const { x, y } = w.middle
    const far = Math.hypot(at.x - x, at.y - y)
    this.heldS = 0
    this.had = true
    this.grasp = FOOTED.has(w.body.mode) && far < HIM && things.every((k) => Math.hypot(at.x - k.x, at.y - k.y) >= far) ? at : null
    if (this.grasp === null) {
      this.clicked = at
    }
  }

  private mouse(dt: number, at: Spot, w: Walker, a: Asked): void {
    const { held } = this.input
    const { x, y } = w.middle
    if (this.grasp !== null) {
      const { grasp } = this
      a.drawn = pullOn(grasp, at)
      a.loosed = !held
      this.pull = held ? { x: x + at.x - grasp.x, y: y + at.y - grasp.y, power: a.drawn.power } : null
      this.grasp = held ? grasp : null
      return
    }
    this.heldS = held && this.had ? this.heldS + dt : 0
    this.had &&= held
    if (this.heldS > HELD_S && a.side === 0 && w.body.mode !== 'lost') {
      a.side = Math.abs(at.x - x) < AT_HIM ? 0 : clamp((at.x - x) / 14, -1, 1)
      if (w.body.mode === 'hold' || w.body.mode === 'mast') {
        a.up = at.y < y - AT_HIM ? 1 : at.y > y + AT_HIM ? -1 : 0
        a.side = Math.sign(a.side) * (a.up === 0 ? 1 : 0)
      } else {
        a.side = w.body.mode === 'air' ? Math.sign(a.side) : a.side
        a.up = w.body.bare === true && Math.abs(at.y - y) > AT_HIM ? Math.sign(y - at.y) : a.up
      }
    }
  }
}
