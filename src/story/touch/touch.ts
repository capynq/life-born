import { HELD_S, STILL } from '../base/press.constants'
import type { Screen } from '../base/screen'
import type { Flight } from '../flight/flight'
import type { Input } from '../flight/input'
import { KEYS } from '../flight/keys.constants'
import type { GlobeClient } from '../globes/globeClient'
import { rigPrepsOf } from '../globes/rigPreps'
import type { Spot } from '../hints/cue'
import { canLand } from '../land/ground/groundWorld'
import { ringOf } from '../land/near/rings'
import type { Lore } from '../lore/lore'
import type { World } from '../system/storySystem'
import { paintTouch } from './paintTouch'
import { reached } from './reach'
import { REACH, RINGED } from './touch.constants'

type Hand = Pick<Input, 'mx' | 'my' | 'held' | 'lost' | 'strayed' | 'clicked' | 'click' | 'took'>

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
  /* The place right under her, ringed: where the hand's key brings her down. */
  ringed: Landfall | null = null

  /* `to`: the world that is ringed for his first landing. */
  constructor(private readonly flight: Flight, private readonly input: Hand, private readonly globes: Pick<GlobeClient, 'turnOf'>, private readonly calm: boolean, private readonly lore: Pick<Lore, 'times'>, private readonly to: () => World | null) {}

  /* Before the flight's own step. The place to come down on, at the very moment the button is let go. */
  step(dt: number, taken = false): Landfall | null {
    const { input, flight } = this
    this.ringed = taken ? null : this.below()
    const at = this.ringed
    if (at !== null && input.took(KEYS.hand[0])) {
      this.drop()
      return at
    }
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

  private over(): World | null {
    return reached(this.flight, this.lore, this.to())
  }

  private below(): Landfall | null {
    const world = this.over()
    if (world === null || !canLand(rigPrepsOf(this.flight.system)[world.id].prep) || this.globes.turnOf(world.id) === null) {
      return null
    }
    const { ship } = this.flight
    const [u, v] = [(ship.x - world.x) / world.r, (ship.y - world.y) / world.r]
    const k = Math.min(1, REACH.under / Math.hypot(u, v))
    return { world, u: u * k, v: v * k }
  }

  /* Where one clicked for a landing that cannot be; it is told once. */
  refused(): Spot | null {
    const { sign } = this
    this.sign = null
    return sign
  }

  /* Something else came between. */
  drop(): void {
    this.ringed = null
    this.press = null
    this.sign = null
  }

  /* What the pointer is on of the world she hangs over. */
  private under(): Press | null {
    const { flight: { lens, system }, input: { mx, my }, globes } = this
    const world = this.over()
    if (world === null) {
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
    this.paintRinged(s)
    if (this.press !== null) {
      paintTouch(s, this.press.x, this.press.y, this.calm ? null : this.press.s / HELD_S)
    }
  }

  private paintRinged(s: Screen): void {
    const { ringed, flight: { lens } } = this
    if (ringed !== null) {
      const { world, u, v } = ringed
      const r = world.r * lens.z
      const { rx, ry, thick, ink, a } = RINGED
      const at = { x: lens.x(world.x) + u * r, y: lens.y(world.y) + v * r }
      for (let n = 0; n < thick; n++) {
        ringOf(s, { ...at, rx: rx + n, ry: ry + n }, ink, a)
      }
    }
  }
}
