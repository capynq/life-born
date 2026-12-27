import type { Screen } from '../../base/screen'
import { SAILS } from '../look/yard/house.constants'
import type { Dyes } from '../look/yard/inks'
import type { Spot } from '../plans/plan'
import { PADS, PASSERS, VENTS, WHEEL } from './alive.constants'
import { paintBreath } from './breath'
import { Crafts, type Flown } from './craft'
import { passes, visits } from './routes'
import { paintBeacon, paintRunway, paintSheen } from './shine'
import { Wheel } from './wheel'

/* For calm eyes all of it stands still at a moment at which one craft lies at its pad. */
const STILL = 16

/* All that goes on about a living yard by itself: the wheel, the light on the mast, small craft, breath, lamps. Everything comes out of the time alone. */
export class YardLife {
  private readonly wheel: Wheel
  private readonly crafts: Crafts
  private readonly flown: Flown = { x: 0, y: 0, k: 1, a: 0, left: false, burns: 0, lifts: 0 }

  constructor(private readonly dyes: Dyes, private readonly calm: boolean) {
    const [r, g, b] = dyes.fill
    this.wheel = new Wheel(dyes, Math.round(r * 3 + g * 5 + b * 7))
    this.crafts = new Crafts(dyes)
  }

  make(sun: Spot): Generator<void> {
    return this.wheel.make(sun)
  }

  private at(t: number): number {
    return this.calm ? STILL : t
  }

  /* What is behind the house. */
  behind(s: Screen, X: number, Y: number, g: number, time: number): void {
    const { flown, crafts } = this
    const t = this.at(time)
    for (const one of PASSERS) {
      if (passes(one, t, flown)) {
        this.fly(s, crafts, one.hull, X, Y, g, t)
      }
    }
    this.wheel.paint(s, X, Y, g, (t / WHEEL.turnS) % 1)
  }

  /* What is before it. */
  over(s: Screen, X: number, Y: number, g: number, time: number): void {
    const { flown, crafts, dyes } = this
    const t = this.at(time)
    if (g > 0.12) {
      SAILS.forEach((one, k) => paintSheen(s, one, X, Y, g, t, k * 1.3))
      paintRunway(s, X, Y, g, t)
      VENTS.forEach((one) => paintBreath(s, one, X, Y, g, t))
    }
    for (const pad of PADS) {
      if (visits(pad, t, g, flown)) {
        this.fly(s, crafts, pad.hull, X, Y, g, t)
      }
    }
    paintBeacon(s, X, Y, g, t, dyes.pale)
  }

  private fly(s: Screen, crafts: Crafts, hull: Parameters<Crafts['paint']>[1], X: number, Y: number, g: number, t: number): void {
    const { flown } = this
    crafts.paint(s, hull, X + flown.x * g, Y + flown.y * g, g * flown.k, flown, t)
  }
}
