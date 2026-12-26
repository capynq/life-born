import { clamp } from '../../base/math'
import type { Input } from '../../flight/input'
import { KEYS } from '../../flight/keys.constants'
import type { Answerers } from '../../force/answerers'
import type { Blow } from '../../force/force'
import { BLOWS } from '../../force/force.constants'
import { FORE } from '../ground/ground.constants'
import type { Cell, Here } from '../here'
import { FIRE } from '../land.constants'
import type { Will } from '../will'
import type { Shuttle } from './shuttle'

/* Her engines held to the ground: the key held while she hovers, or a press held on her shadow, right under her. Every other press flies her, at once. */
export class Fire {
  /* Where a press that is not for the fire lay, for one step. */
  tap: { x: number; y: number } | null = null
  /* It burns. */
  on = false
  private held = 0
  /* The press on her shadow, while it is held. */
  private pressed: { x: number; y: number } | null = null
  /* How long one who lives here has had it over him. */
  private wound = 0

  constructor(private readonly here: Here, private readonly ship: Shuttle, private readonly input: Input) {}

  /* Where she is led with the fire on, by the pointer or the keys, or null while it is not held. */
  step(dt: number, will: Will, press: { x: number; y: number } | null): Cell | null {
    const { here, ship, input } = this
    const key = input.down(...KEYS.tool) === 1
    if (press !== null) {
      this.pressed = this.isUnder(press) ? press : null
      this.held = 0
    }
    this.held = this.pressed !== null && will.held && !will.rise ? this.held + dt : 0
    this.on = key || this.held >= FIRE.after
    const brief = this.pressed !== null && !will.held && !this.on
    this.tap = brief || (press !== null && this.pressed === null) ? (this.pressed ?? press) : null
    this.pressed = will.held ? this.pressed : null
    if (!this.on) {
      this.wound = 0
      return null
    }
    return key ? { col: ship.col + will.x * FIRE.fast, row: ship.row + will.y * FIRE.fast } : here.under(input.mx, input.my)
  }

  private isUnder({ x, y }: { x: number; y: number }): boolean {
    const { here, ship } = this
    return !ship.isAt(here, x, y) && Math.hypot(x - here.x(ship.col), (y - here.y(ship.row, ship.col)) / FORE) < FIRE.under
  }

  /* All under her feels it; the living only after a wind-up that letting go calls off. */
  burn(dt: number, answerers: Answerers): void {
    const { blow } = this
    const all = answerers.around(blow.force, blow.at, blow.reach)
    this.wound = blow.strength > 0 && all.some((k) => k.harms === true) ? this.wound + dt : 0
    for (const k of all) {
      if (k.harms !== true || this.wound >= BLOWS.windup) {
        k.hit(blow, dt)
      }
    }
  }

  /* What it does to the ground under her: the lower she is the hotter. */
  get blow(): Blow {
    const { ship } = this
    return { force: 'heat', at: { col: ship.col, row: ship.row }, dir: { x: 0, y: 0 }, reach: FIRE.reach, strength: clamp((FIRE.from - ship.z.x) / FIRE.over), by: 'ship' }
  }
}
