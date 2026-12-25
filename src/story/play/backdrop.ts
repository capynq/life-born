import { Screen } from '../base/screen'
import type { Universe } from '../sky/universe'
import type { SkyView } from '../sky/view'
import { SKY } from './play.constants'

/* The sky of a flight: one picture of the real universe about her star, larger than the screen, that slides a little against her way. It is painted once and only copied after that. */
export class Backdrop {
  private readonly sheet = new Screen()
  /* What the middle of the picture shows of the universe now. */
  readonly seen: SkyView = { u: 0, v: 0, box: 1 }
  private readonly made = { u: 0, v: 0 }

  /* `view` is what the middle of the picture shows; the star one is at is left out, for it is drawn as the sun. */
  compose(universe: Universe, view: SkyView, s: Screen, starId: number, nowS: number): void {
    Object.assign(this.seen, view)
    this.made.u = view.u
    this.made.v = view.v
    this.sheet.size(s.w + SKY.rim * 2, s.h + SKY.rim * 2, false)
    universe.paint(this.sheet, view, nowS, SKY.bright, starId)
  }

  /* `x`, `y`: how far she has gone since it was painted. It never slides past its rim. */
  paint(s: Screen, x: number, y: number): void {
    const { rim } = SKY
    const dx = rim + Math.round((rim - 1) * Math.tanh((x * SKY.slide) / rim))
    const dy = rim + Math.round((rim - 1) * Math.tanh((y * SKY.slide) / rim))
    this.seen.u = this.made.u + (dx - rim) / this.seen.box
    this.seen.v = this.made.v + (dy - rim) / this.seen.box
    const from = this.sheet.px32
    const to = s.px32
    for (let j = 0; j < s.h; j++) {
      let o = (j + dy) * this.sheet.w + dx
      const end = (j + 1) * s.w
      for (let k = j * s.w; k < end; k++) {
        to[k] = from[o++]
      }
    }
  }
}
