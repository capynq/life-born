import type { Input } from './flight/input'
import type { Link } from './start/link'
import type { Hints } from './hints/hints'
import type { Journey } from './journey'
import { FlightScene } from './play/flightScene'
import { Landings } from './play/landings'
import type { Loop } from './play/loop'
import type { Stage } from './play/stage'
import { seekRivers } from './river/devRiver'
import type { Stood } from './station/ofStar'
import type { Kind } from './station/plans/plan'
import { YARD as YEARS } from './station/yard/growth.constants'
import { newYard, workOf } from './station/yard/growth'
import { dyeOf } from './village/dyes'
import { chargeRowsOf } from '../ui/shieldPixels'

interface Ports {
  loop: Loop
  link: Link
  stage: Stage
  journey: Journey
  hints: Hints
  input: Input
}

/* `&jump` in the address: she can leap from the start, until her growth gives it to her. */
const JUMP_PARAM = 'jump'

/* `&station` in the address: the first star has the dark station; `&station=relay`: it has the relay; `&station=yard`: the yard of a people of its own, with a ship half made. */
const STATION_PARAM = 'station'
const RELAY: Kind = 'relay'
const YARD: Kind = 'yard'
const MADE_UP = { civ: 3, slot: -1, hue: 7, charge: 'whale', grown: 0.6 } as const
const SHIP_YEARS = YEARS.ship / workOf(newYard(MADE_UP.civ, 0), YEARS.after + YEARS.ship)
/* `&grown=0.9`: how far that ship is. */
const GROWN_PARAM = 'grown'
/* The post is long behind her. */
const BEHIND: Stood = { star: -1, sys: -1, taken: true }

/* `&belt` in the address: each star has a belt between its worlds, and she comes to the first by one of the great rocks there. */
const BELT_PARAM = 'belt'
const BELT = { kind: 'asteroid', x0: 0.55, x1: 0.9, count: 300, off: 150 } as const

const besideBelt: Journey['first'] = {
  facts: (is) => (is.spec.belts.some((k) => k.kind === 'asteroid') ? is : { ...is, spec: { ...is.spec, belts: [BELT, ...is.spec.belts] } }),
  put: (flight, w, h) => {
    const g = flight.system.anchors.find((a) => a.world === null)
    if (g !== undefined) {
      const { x, y } = g.middle(1)
      const far = 1 + BELT.off / Math.hypot(x, y)
      flight.restore({ t: 0, by: null, x: x * far, y: y * far, vx: g.vx, vy: g.vy, heading: Math.atan2(-y, -x) }, w, h)
    }
  },
}

/* `&rock` in the address: he wears the push glove, and a burning rock comes soon after he steps out. */
const ROCK_PARAM = 'rock'

/* `&river` in the address: she comes down by a lake, with `&river=ice` on snow. */
const RIVER_PARAM = 'river'

/* `window.__story`, for tests and tools in dev builds. */
export function wireDevStory(ports: Ports): void {
  const { loop, link, journey } = ports
  const params = new URLSearchParams(location.search)
  if (params.has(JUMP_PARAM)) {
    journey.voyage.grown.jump = true
  }
  journey.stationFirst = params.has(STATION_PARAM) && params.get(STATION_PARAM) !== YARD
  journey.first = params.has(BELT_PARAM) ? besideBelt : null
  journey.rockFirst = params.has(ROCK_PARAM)
  const river = params.get(RIVER_PARAM)
  if (river !== null) {
    seekRivers(river)
  }
  if (params.get(STATION_PARAM) === YARD) {
    let risen = NaN
    journey.makersOf = () => {
      risen = Number.isNaN(risen) ? (link.frame?.worldYear ?? 0) - YEARS.after - SHIP_YEARS * Number(params.get(GROWN_PARAM) ?? MADE_UP.grown) : risen
      return { ...MADE_UP, dye: dyeOf(MADE_UP), sign: chargeRowsOf(MADE_UP.charge, true), risen }
    }
  }
  if (params.get(STATION_PARAM) === RELAY) {
    journey.voyage.grown.station = BEHIND
  }
  Object.assign(window, {
    __story: {
      ...ports,
      age: () => link.age,
      scene: () => loop.now,
      flight: () => (loop.now instanceof FlightScene || loop.now instanceof Landings ? loop.now.flight : null),
      costs: () => [...loop.costs.subarray(0, Math.min(loop.frames, loop.costs.length))],
    },
  })
}
