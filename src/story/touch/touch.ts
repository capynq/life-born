import { HELD_S, STILL } from '../base/press.constants'
import type { Screen } from '../base/screen'
import type { Flight } from '../flight/flight'
import type { Input } from '../flight/input'
import type { GlobeClient } from '../globes/globeClient'
import { rigPrepsOf } from '../globes/rigPreps'
import type { Spot } from '../hints/cue'
import { canLand } from '../land/ground/groundWorld'
import type { World } from '../system/storySystem'
import { paintTouch } from './paintTouch'
import { REACH } from './touch.constants'

type Hand = Pick<Input, 'mx' | 'my' | 'held' | 'lost' | 'strayed' | 'clicked' | 'click'>

/* Where she is to come down: a world, and the place on its disc in its radii. */
export interface Landfall {
  world: World
  u: number
  v: number
}

interface Press extends Landfall, Spot {
  /* There is ground to come down on. */
  firm: boolean
  /* Seconds the button is down. */
  s: number
}

/* A press on the world under her tells only later what it is. Let go soon it is a click: she comes down there, or is told that there is no ground. Held on it looks at that world, moved it leads her: both are her pilot's, who gets it then. */
export class Touch {
  private press: Press | null = null
  private sign: Spot | null = null

  constructor(private readonly flight: Flight, private readonly input: Hand, private readonly globes: Pick<GlobeClient, 'turnOf'>, private readonly calm: boolean) {}

  /* Before the flight's own step. The place to come down on, at the very moment the button is let go. */
  step(dt: number): Landfall | null {
    const { input, flight } = this
    if (input.clicked) {
      this.sign = null
      this.press = this.under()
      if (this.press?.firm === true) {
        input.click()
      }
    }
    const { press } = this
    if (press === null) {
      return null
    }
    if (flight.whole.open || input.lost) {
      this.drop()
      return null
    }
    const moved = Math.hypot(input.mx - press.x, input.my - press.y) > STILL
    if (!input.held && !moved) {
      this.press = null
      this.sign = press.firm ? null : { x: press.x, y: press.y }
      return press.firm ? press : null
    }
    press.s += dt
    if (moved || press.s > HELD_S) {
      this.press = null
      input.clicked ||= press.firm
      input.strayed = moved
    }
    return null
  }

  /* Where one clicked for a landing that cannot be; it is told once. */
  refused(): Spot | null {
    const { sign } = this
    this.sign = null
    return sign
  }

  /* Something else came between. */
  drop(): void {
    this.press = null
    this.sign = null
  }

  /* What the pointer is on of the world she hangs over. */
  private under(): Press | null {
    const { flight: { lens, ship, system, whole }, input: { mx, my }, globes } = this
    const { world } = ship.field
    if (world === null || whole.open || Math.hypot(ship.x - world.x, ship.y - world.y) > world.r * REACH.ship) {
      return null
    }
    const r = world.r * lens.z
    const u = (mx - lens.x(world.x)) / r
    const v = (my - lens.y(world.y)) / r
    const firm = canLand(rigPrepsOf(system)[world.id].prep)
    /* While its globe is not painted yet a press is like one on any other world. */
    return Math.hypot(u, v) > REACH.rim || (firm && globes.turnOf(world.id) === null) ? null : { world, u, v, firm, x: mx, y: my, s: 0 }
  }

  paint(s: Screen): void {
    if (this.press !== null) {
      paintTouch(s, this.press.x, this.press.y, this.calm ? null : this.press.s / HELD_S)
    }
  }
}
