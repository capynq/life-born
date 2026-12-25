import type { Screen } from '../base/screen'
import { Gas } from './gas'
import type { Matter } from './matter'
import { Starfield } from './starfield'
import type { SkyView } from './view'

/* The whole universe on the picture as it is now: gas, stars, and the faint lights behind. The run-up paints it every frame; the sky of a flight is one picture of it. */
export class Universe {
  readonly gas = new Gas()
  private readonly stars = new Starfield()

  constructor(readonly matter: Matter) {}

  /* `bright` lets the gas come up out of the dark, `without` leaves out the star one is at. */
  paint(s: Screen, view: SkyView, nowS: number, bright = 1, without = -1): void {
    this.gas.gather(this.matter, view, s.w, s.h)
    this.gas.paint(s, view, bright)
    this.stars.deep(s, view.u * view.box, view.v * view.box)
    this.stars.paint(s, this.matter, view, nowS, without)
  }
}
