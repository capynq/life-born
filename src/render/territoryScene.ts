import type { CivMarks } from './civMarks'
import type { CraftLeg, SystemCraft, TripCraft } from './trafficTypes'

/* The civ scene the page builds each tick and the territory renderer draws (LB-9 C4, LB-124 map A): one stamp per settled light, each civ's stamps in one run, plus the marks. */

export interface CivStamps {
  n: number
  x: Float32Array
  y: Float32Array
  /* The kernel's reach in pixels; a lone stamp's region has a radius of INNER_SHARE of it. */
  r: Float32Array
  group: Int32Array
  team: Int32Array
  fill: Uint8Array
  wash: Uint8Array
  edge: Uint8Array
  alpha: Float32Array
  ended: Uint8Array
  /* The civ's texture (civHues PATTERNS): how its own region's half-tone is laid and whether its outline is notched, so two civs of one hue stay apart. */
  pattern: Uint8Array
}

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

export interface CivScene extends CivMarks {
  stamps: CivStamps
  /* The half-tone share of a region's pixels that take the fill ink, and of shared ground's. */
  density: number
  sharedDensity: number
  /* Shared ground in stripes of its two strongest civs' inks (the civilisations view at galaxy zoom), or plain grey under the star pips (closer in). */
  stripes: boolean
  /* The default view at galaxy zoom: shared ground draws nothing, so the stars stay the picture; only ground a civ clearly holds shows. */
  quiet: boolean
  /* The civilisations view: the empty pixels of a region take the wash ink, and the fill draws over the bodies. */
  view: boolean
  /* Whether borders are drawn at all, and the pairs of civs that chose a border (CivChronicle pairOf keys): only where two such civs' ground meets is a border line drawn. */
  fronts: boolean
  borders: ReadonlySet<number>
  shipAlpha: number
  /* For the replay (territoryMemo): the wall time, the camera pose, and for how many seconds a settle may stand while the camera holds still though lights came or went (0: never). */
  at: number
  pose: { x: number; y: number; zoom: number }
  stale: number
  /* The swarmed stars by host body id: each is drawn dimmer and redder (the map and galaxy zoom); and the strength of their infrared halo in the civilisations view (0: none). */
  swarms: ReadonlyMap<number, SwarmLook>
  swarmHalo: number
  /* The system view's collectors (W5): each swarm holder's hue by civ id, the home rings by host body id, and the seconds the collectors have turned (the civ clock's flow: still while paused). */
  swarmHue: ReadonlyMap<number, number>
  homeRings: ReadonlyMap<number, readonly HomeRing[]>
  swarmSpin: number
  /* In-system traffic (LB-133 step 6): each host star's craft by body id, the legs of real launches in view, the years the traffic clock has moved and its last moving pace (years a second), and the system view's craft alpha from the ladder (0: none). */
  craft: ReadonlyMap<number, SystemCraft>
  craftLegs: readonly CraftLeg[]
  craftYears: number
  craftPace: number
  craftAlpha: number
  /* The watched system's real trips (LB-133 sysTrips, src/app/tripScene.ts): drawn one for one on its lanes slow enough to watch. */
  trips: readonly TripCraft[]
  tripSys: number
  tripLive: boolean
  tripYear: number
  tripPace: number
}

const NO_BORDERS: ReadonlySet<number> = new Set()
const NO_SWARMS: ReadonlyMap<number, SwarmLook> = new Map()
const NO_HUES: ReadonlyMap<number, number> = new Map()
const NO_RINGS: ReadonlyMap<number, readonly HomeRing[]> = new Map()
const NO_CRAFT: ReadonlyMap<number, SystemCraft> = new Map()
const NO_LEGS: readonly CraftLeg[] = []
const NO_TRIPS: readonly TripCraft[] = []

export function emptyStamps(): CivStamps {
  return { n: 0, x: new Float32Array(0), y: new Float32Array(0), r: new Float32Array(0), group: new Int32Array(0), team: new Int32Array(0), fill: new Uint8Array(0), wash: new Uint8Array(0), edge: new Uint8Array(0), alpha: new Float32Array(0), ended: new Uint8Array(0), pattern: new Uint8Array(0) }
}

export function growStamps(s: CivStamps, n: number): CivStamps {
  if (s.x.length >= n) {
    return s
  }
  const size = Math.max(n, s.x.length * 2, 64)
  return { n: s.n, x: new Float32Array(size), y: new Float32Array(size), r: new Float32Array(size), group: new Int32Array(size), team: new Int32Array(size), fill: new Uint8Array(size), wash: new Uint8Array(size), edge: new Uint8Array(size), alpha: new Float32Array(size), ended: new Uint8Array(size), pattern: new Uint8Array(size) }
}

export function emptyScene(): CivScene {
  return { swarms: NO_SWARMS, swarmHalo: 0, swarmHue: NO_HUES, homeRings: NO_RINGS, swarmSpin: 0, craft: NO_CRAFT, craftLegs: NO_LEGS, craftYears: 0, craftPace: 0, craftAlpha: 0, trips: NO_TRIPS, tripSys: -1, tripLive: false, tripYear: 0, tripPace: 0, stamps: emptyStamps(), density: 0.5, sharedDensity: 0.25, stripes: true, quiet: false, view: false, fronts: true, borders: NO_BORDERS, shipAlpha: 1, at: 0, pose: { x: 0, y: 0, zoom: 1 }, stale: 0, pips: [], rings: [], diamonds: [], dots: [], lines: [], crowns: [], ships: [] }
}

/* The pair key of two civs, as CivChronicle keeps its borders. */
export function pairOf(a: number, b: number): number {
  return Math.min(a, b) * 1048576 + Math.max(a, b)
}
