import { Evening } from './evening/evening'
import { SOON } from './evening/evening.constants'
import { seekBeasts } from './beasts/devBeasts'
import type { Input } from './flight/input'
import type { Link } from './start/link'
import type { Hints } from './hints/hints'
import type { Journey } from './journey'
import { FlightScene } from './play/flightScene'
import { Landings } from './play/landings'
import type { Loop } from './play/loop'
import type { Stage } from './play/stage'
import { seekRivers } from './river/devRiver'
import { Breach } from './station/breach/breach'
import { Husks } from './station/husk/husks'
import { Guards } from './station/keeper/kept'
import { buildersOf } from './station/ofPeople'
import type { Stood } from './station/ofStar'
import type { Kind } from './station/plans/plan'
import { YARD as YEARS } from './station/yard/growth.constants'
import { newYard, workOf } from './station/yard/growth'
import { PURPOSES } from './station/ships/people'
import type { Asked, Builders } from './station/ships/row'
import { Suit } from './suit/suit'
import { WAYS, type WayName } from './station/ships/shipwright'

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

/* `&station` in the address: the first star has the dark station; `&station=relay`: it has the relay; `&station=yard`: the yard of a people of its own, with a ship half made; and with `&dead`: one whose people are gone. */
const STATION_PARAM = 'station'
const DEAD_PARAM = 'dead'
const RELAY: Kind = 'relay'
const YARD: Kind = 'yard'
const MADE_UP = { civ: 3, slot: -1, grown: 0.6 } as const
const SHIP_YEARS = YEARS.ship / workOf(newYard(MADE_UP.civ, 0), YEARS.after + YEARS.ship)
/* `&grown=0.9`: how far that ship is. */
const GROWN_PARAM = 'grown'
/* `&made=7&way=whale&purpose=colony`: the people of that number builds there, all its ships in that way and for that purpose. */
const WAY_PARAM = 'way'
const PURPOSE_PARAM = 'purpose'
const MADE_PARAM = 'made'
const isWay = (way: string | null): way is WayName => way !== null && way in WAYS
const NATURES = ['land', 'sea', 'ice', 'desert'] as const

function madeUp(params: URLSearchParams, seed: number): { by: Builders; asked: Asked } {
  const made = Number(params.get(MADE_PARAM) ?? 1)
  const way = params.get(WAY_PARAM)
  return {
    by: buildersOf(seed, made, NATURES[made % 4]),
    asked: { way: isWay(way) ? way : undefined, purpose: PURPOSES.find((k) => k === params.get(PURPOSE_PARAM)) },
  }
}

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

/* `&beasts` in the address: life has come on land already, and she comes down where a herd lives. */
const BEASTS_PARAM = 'beasts'

/* `&breach` in the address: a rock comes through the wall of the living yard as soon as he is in its rooms. */
const BREACH_PARAM = 'breach'
/* `&guard` in the address, with `&station`: the old one is in that station and hunts. */
const GUARD_PARAM = 'guard'
/* `&dusk` in the address: the evening comes soon after he steps out, and this world has hunters. */
const DUSK_PARAM = 'dusk'

/* `&rock` in the address: he wears the push glove, and a burning rock comes soon after he steps out. */
const ROCK_PARAM = 'rock'

/* `&suit` in the address: both pieces of the suit lie beside him where he comes down. */
const SUIT_PARAM = 'suit'

/* `&line` in the address: he wears his line from the start. */
const LINE_PARAM = 'line'

/* `&rod` in the address: the spark rod besides; with `&line` alone it stands in its storm. */
const ROD_PARAM = 'rod'

/* `&river` in the address: she comes down by a lake, with `&river=ice` on snow. */
const RIVER_PARAM = 'river'

/* `window.__story`, for tests and tools in dev builds. */
export function wireDevStory(ports: Ports): void {
  const { loop, link, journey } = ports
  const params = new URLSearchParams(location.search)
  if (params.has(JUMP_PARAM)) {
    journey.voyage.grown.jump = true
  }
  const dead = params.get(STATION_PARAM) === YARD && params.has(DEAD_PARAM)
  Husks.sure = dead
  journey.stationFirst = params.has(STATION_PARAM) && (params.get(STATION_PARAM) !== YARD || dead)
  journey.first = params.has(BELT_PARAM) ? besideBelt : null
  journey.rockFirst = params.has(ROCK_PARAM)
  journey.lineFirst = params.has(LINE_PARAM) || params.has(ROD_PARAM)
  journey.rodFirst = params.has(ROD_PARAM)
  if (params.has(BEASTS_PARAM)) {
    seekBeasts()
  }
  Breach.soon = params.has(BREACH_PARAM)
  Guards.sure = params.has(GUARD_PARAM)
  Suit.soon = params.has(SUIT_PARAM)
  Evening.soon = params.has(DUSK_PARAM) ? SOON : null
  const river = params.get(RIVER_PARAM)
  if (river !== null) {
    seekRivers(river)
  }
  if (params.get(STATION_PARAM) === YARD && !dead) {
    let risen = NaN
    const made = madeUp(params, link.seed)
    journey.makersOf = () => {
      risen = Number.isNaN(risen) ? (link.frame?.worldYear ?? 0) - YEARS.after - SHIP_YEARS * Number(params.get(GROWN_PARAM) ?? MADE_UP.grown) : risen
      return { civ: MADE_UP.civ, slot: MADE_UP.slot, risen, ...made }
    }
  }
  if (params.get(STATION_PARAM) === RELAY || dead) {
    journey.voyage.grown.station = BEHIND
  }
  if (dead) {
    journey.voyage.grown.relay = BEHIND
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
