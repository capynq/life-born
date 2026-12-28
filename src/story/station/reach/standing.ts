import { Dissolve } from '../../base/dissolve'
import { smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Flight } from '../../flight/flight'
import { GRAIN, LAMP_OUT } from '../berth.constants'
import { paintBeacons } from '../faults/look/trail'
import { huskPlan } from '../husk/husk'
import { paintPanes } from '../keeper/look/paintPanes'
import type { Plan, StillPlan } from '../plans/plan'
import { PLANS } from '../plans/plans'
import type { StationScene } from '../stationScene'
import { Faraway } from '../view/faraway'
import { Sheets, type Laid } from '../view/sheets'
import { MAKES_MS } from '../view/view.constants'
import type { YardView } from '../view/yardView'
import type { Yard } from '../yard/yard'

/* Something that stands there, as it is painted. */
export interface Stands { plan: Plan; sheets: Laid; far: Faraway }

/* `seed`: who they were that built it, where that matters. */
export function stillOne(kind: StillPlan['kind'], seed: number): Stands {
  const sheets = new Sheets(kind === 'husk' ? huskPlan(seed) : PLANS[kind])
  return { plan: sheets.plan, sheets, far: new Faraway(sheets) }
}

interface Living { yard: Yard; view: YardView }

/* How it stands in the flight's own picture, its middle at X, Y, `g` of its size and so much of it seen. */
export class Standing {
  private readonly fade = new Dissolve()

  constructor(private readonly is: Stands, private readonly living: Living | null, private readonly station: Pick<StationScene, 'lights' | 'relay' | 'faults' | 'wreck' | 'keeper'>, private readonly flight: Flight, private readonly calm: boolean) {}

  paint(s: Screen, X: number, Y: number, g: number, a: number): void {
    const { is: { far, sheets, plan: { lamp: at, box } }, living, calm, station, flight: { t, camera } } = this
    const shows = a * smooth(LAMP_OUT, 1, camera.out)
    if (living !== null) {
      this.alive(s, living, [Math.round(X), Math.round(Y)], g, Math.max(shows, a * smooth(GRAIN.gone, GRAIN.all, g * box.w)))
      return
    }
    if (g >= 1) {
      station.wreck?.behind(s, Math.round(X), Math.round(Y), g)
      sheets.lay(s, Math.round(X), Math.round(Y), 0)
      station.lights(s, Math.round(X), Math.round(Y))
      return
    }
    if (a >= 1) {
      station.wreck?.behind(s, X, Y, g)
    }
    far.paint(s, X, Y, g, a)
    if (shows > 0) {
      far.lamp(s, X, Y, g, shows, { t, calm, at })
      paintBeacons(s, X, Y, station.faults, { g, a: shows })
      station.relay?.paint(s, X, Y, g, shows, { t, calm })
    }
    if (station.keeper !== null && shows > 0) {
      paintPanes(s, X, Y, g, station.keeper.panes, shows)
    }
    if (a >= 1 && shows >= 1) {
      station.wreck?.over(s, X, Y, g)
    }
  }

  /* The living yard, all at once with its folk and its lights. */
  private alive(s: Screen, { yard, view }: Living, [x, y]: readonly [number, number], g: number, shows: number): void {
    const { is: { far, sheets }, fade } = this
    if (shows <= 0) {
      return
    }
    yard.paints(MAKES_MS)
    if (shows < 1) {
      fade.take(s)
    }
    view.behind(s, x, y, g)
    if (g >= 1) {
      sheets.lay(s, x, y, 0)
    } else {
      far.paint(s, x, y, g, 1)
    }
    view.over(s, x, y, g, null)
    view.before(s)
    fade.over(s, 1 - shows)
  }
}
