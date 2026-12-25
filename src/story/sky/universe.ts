import { mix } from '../base/math'
import type { Screen } from '../base/screen'
import { Gas, type Lane } from './gas'
import { DEEP } from './sky.constants'
import type { Matter } from './matter'
import { Starfield } from './starfield'
import type { SkyView } from './view'

/* The whole universe on the picture as it is now: gas, stars, and the faint lights behind. The run-up paints it every frame; the sky of a flight is one picture of it. */
export class Universe {
  readonly gas = new Gas()
  readonly stars = new Starfield()

  constructor(readonly matter: Matter) {}

  /* `bright` lets the gas come up out of the dark, `without` leaves out the star one is at, `stars` 0 to 1 lets the stars come up. */
  paint(s: Screen, view: SkyView, nowS: number, bright = 1, without = -1, stars = 1): void {
    this.clouds(s, view, bright, null, stars)
    this.stars.paint(s, this.matter, view, nowS, without, stars)
  }

  /* The gas alone and the faint lights behind it; a lane may be open through it. */
  clouds(s: Screen, view: SkyView, bright: number, lane: Lane | null, stars = 0): void {
    this.gas.gather(this.matter, view, s.w, s.h)
    if (lane !== null) {
      this.gas.part(lane)
    }
    this.gas.paint(s, view, bright)
    this.stars.deep(s, view.u * view.box, view.v * view.box, mix(DEEP.least, 1, stars))
  }
}
