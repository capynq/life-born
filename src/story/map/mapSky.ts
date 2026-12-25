import { mix } from '../base/math'
import { Screen } from '../base/screen'
import { SKY } from '../play/play.constants'
import type { Universe } from '../sky/universe'
import { stands, type SkyView } from '../sky/view'
import { GROUND_GAS, SKY_STEPS } from './map.constants'

/* The universe behind the map: on the way out its gas steps back to a faint ground, and the stars of the flight's sky give way to the map's own. It is painted only while the view moves. */
export class MapSky {
  private readonly sheet = new Screen()
  private readonly was = { u: NaN, v: NaN, box: 0, back: -1, without: -2 }

  constructor(private readonly universe: Universe) {}

  /* `out`: how far it is the map already, 0 to 1. `without`: the star that is still a sun. */
  paint(s: Screen, view: SkyView, out: number, without: number, nowS: number): void {
    const { sheet, was } = this
    const back = Math.round(out * SKY_STEPS) / SKY_STEPS
    if (!stands(view, was) || back !== was.back || without !== was.without || sheet.w !== s.w || sheet.h !== s.h) {
      sheet.size(s.w, s.h, false)
      this.universe.paint(sheet, view, nowS, mix(SKY.bright, GROUND_GAS, back), without, 1 - back)
      Object.assign(was, { ...view, back, without })
    }
    s.px32.set(sheet.px32)
  }
}
