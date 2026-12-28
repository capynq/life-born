import { turnTo } from '../../base/math'
import type { Flight } from '../../flight/flight'
import type { Cue } from '../cue'
import { FAR_OFF, NEEDY, SKY_CUE } from '../hints.constants'

/* Where he goes, and how far its rim is from its middle. */
export interface Whither {
  readonly x: number
  readonly y: number
  readonly r: number
}

/* The way is long and her nose is on it: that is the moment for the burn. */
export class Burns {
  /* Seconds he could have burned and did not, and that he burns now. */
  private waits = 0
  private s = 0
  private at: Whither | null = null

  constructor(private readonly flight: Flight) {}

  /* So far she has to go at the pace her engine comes to. */
  private get long(): boolean {
    const { flight: { ship }, at } = this
    return at !== null && Math.hypot(at.x - ship.x, at.y - ship.y) - at.r > FAR_OFF.way
  }

  private get right(): boolean {
    const { flight: { ship }, at } = this
    return at !== null && Math.abs(turnTo(ship.heading, Math.atan2(at.y - ship.y, at.x - ship.x))) < SKY_CUE.right
  }

  /* True at the moment he has burned for long enough to have felt it. */
  step(dt: number, at: Whither | null): boolean {
    const { flight: { ship, pilot, needs, whole } } = this
    this.at = at
    const was = this.s
    this.s = ship.boost.x > FAR_OFF.burns && pilot.goal === null ? this.s + dt : 0
    const flies = ship.main.x > SKY_CUE.idle || whole.open
    this.waits = this.s > 0 || !flies || !this.long || !this.right || pilot.goal !== null || needs.fuel < NEEDY ? 0 : this.waits + dt
    return was < FAR_OFF.felt && this.s >= FAR_OFF.felt
  }

  /* `often`: how often he did it. One who knows it is told by its key alone, and later. */
  cue(often: number): Cue | null {
    const { lens } = this.flight
    return this.waits < (often < FAR_OFF.knows ? FAR_OFF.after : FAR_OFF.again) ? null : { act: 'burn', need: 'now', yields: true, still: often > 0 ? true : undefined, x: lens.px, y: lens.py - SKY_CUE.self }
  }
}
