import type { CivMarks } from './civMarks'
import { emptyHeld, type HeldStars } from './glass/held'
import type { Lane } from './glass/lanes'
import type { ShareRing } from './glass/shareRing'
import type { GuardSite } from './guard/guardRule'
import type { SightSite } from './sights/sightRule'
import type { GroundRig, StationSeat } from './stations/stationHomes'
import type { CraftLeg, SystemCraft, TripCraft } from './trafficTypes'
import type { YardSite } from './yards/yardRule'

/* The civ scene the page builds each tick and the glass draws (LB-9 C4, LB-133): the held stars, each people's in one run, the lanes and rings, and the marks. */

/* A star's swarm as the map draws it (W5): the share of its light caught, and the civ that holds the light, -1 for a derelict. */
export interface SwarmLook {
  swarm: number
  civ: number
}

/* A home world's ring as the system view marks it (W5, design 11.3): the planet's slot round its host, the ring (0 to 1) and the builder's hue. */
export interface HomeRing {
  slot: number
  ring: number
  hue: number
}

/* How the glass looks this tick. */
export interface GlassLook {
  /* The ground's reach round a held star in pixels, 0 where there is none (from afar, inside a system). */
  reach: number
  /* The chosen people and the one under the pointer, -1 for none. */
  chosen: number
  hovered: number
  /* The seconds the traffic has moved: still while the game is paused and under reduced motion. */
  flow: number
  /* The capitals' crowns: their alpha, and the held stars that wear one, by their place in `held`. */
  crowns: number
  crowned: readonly number[]
  /* The share of its light the art keeps behind the glass, 1 for all of it. */
  dim: number
  /* Whether a pick eases in: not under reduced motion, nor in stills. */
  eased: boolean
  /* The trade tree was built anew this tick, so the ground waits for the next one. */
  rest: boolean
}

export interface CivScene extends CivMarks {
  held: HeldStars
  lanes: Lane[]
  shares: readonly ShareRing[]
  glass: GlassLook
  /* The civilisations view: panes fill, and the art steps back behind them. */
  view: boolean
  /* The wall time, the camera pose, and whether the ground settles by beats (1) or whole on every tick (0). */
  at: number
  pose: { x: number; y: number; zoom: number }
  stale: number
  /* The swarmed stars by host body id: each is drawn as its plates, at every zoom (swarmStars.ts). */
  swarms: ReadonlyMap<number, SwarmLook>
  /* Each swarm holder's hue by civ id, the home rings by host body id, and the seconds the plates have turned (the civ clock's flow: still while paused). */
  swarmHue: ReadonlyMap<number, number>
  homeRings: ReadonlyMap<number, readonly HomeRing[]>
  swarmSpin: number
  /* In-system traffic (LB-133 step 6): each host star's craft by body id, the legs of real launches in view, the years the traffic clock has moved and its last moving pace (years a second), and the system view's craft alpha from the ladder (0: none). */
  craft: ReadonlyMap<number, SystemCraft>
  craftLegs: readonly CraftLeg[]
  craftYears: number
  craftPace: number
  craftAlpha: number
  /* The seats with stations over them by system id, the seconds the stations go by, and a world's globe as it stands now, null for one not made yet (LB-143). */
  stations: ReadonlyMap<number, readonly StationSeat[]>
  stationClock: number
  /* The seconds the miners go by: from 0 at the page's start, and 0 under reduced motion. */
  mineClock: number
  /* The warships and wrecks round worlds by system id, and the world's year, by which wrecks go. */
  guards: ReadonlyMap<number, readonly GuardSite[]>
  worldYear: number
  /* The yards where a people puts its ships together, and the rare sights, by system id. */
  yards: ReadonlyMap<number, readonly YardSite[]>
  sights: ReadonlyMap<number, SightSite>
  rigAt: (hostId: number, slot: number) => GroundRig | null
  /* Each people's hue, for the ships of its trips. */
  civHue: (civ: number) => number
  /* The watched system's real trips (LB-133 sysTrips, src/app/tripScene.ts): drawn one for one on its lanes slow enough to watch. */
  trips: readonly TripCraft[]
  /* Its builders that have not left yet. */
  tripsDue: readonly TripCraft[]
  tripSys: number
  tripLive: boolean
  tripYear: number
  tripPace: number
}

const NO_SWARMS: ReadonlyMap<number, SwarmLook> = new Map()
const NO_HUES: ReadonlyMap<number, number> = new Map()
const NO_RINGS: ReadonlyMap<number, readonly HomeRing[]> = new Map()
const NO_CRAFT: ReadonlyMap<number, SystemCraft> = new Map()
const NO_STATIONS: ReadonlyMap<number, readonly StationSeat[]> = new Map()
const NO_GUARDS: ReadonlyMap<number, readonly GuardSite[]> = new Map()
const NO_YARDS: ReadonlyMap<number, readonly YardSite[]> = new Map()
const NO_SIGHTS: ReadonlyMap<number, SightSite> = new Map()
const NO_LEGS: readonly CraftLeg[] = []
const NO_TRIPS: readonly TripCraft[] = []

export function emptyScene(): CivScene {
  return { swarms: NO_SWARMS, swarmHue: NO_HUES, homeRings: NO_RINGS, swarmSpin: 0, craft: NO_CRAFT, craftLegs: NO_LEGS, craftYears: 0, craftPace: 0, craftAlpha: 0, stations: NO_STATIONS, stationClock: 0, mineClock: 0, guards: NO_GUARDS, worldYear: 0, yards: NO_YARDS, sights: NO_SIGHTS, rigAt: () => null, civHue: () => 0, trips: NO_TRIPS, tripsDue: NO_TRIPS, tripSys: -1, tripLive: false, tripYear: 0, tripPace: 0, held: emptyHeld(), lanes: [], shares: [], glass: { reach: 0, chosen: -1, hovered: -1, flow: 0, crowns: 1, crowned: [], dim: 1, eased: false, rest: false }, view: false, at: 0, pose: { x: 0, y: 0, zoom: 1 }, stale: 0, rings: [], diamonds: [], dots: [], crowns: [], ships: [] }
}
