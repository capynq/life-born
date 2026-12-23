import { BINARY } from '../config'
import { Flag, Kind } from '../sim/bodies'
import { drawnOrbitRadius, type SystemSpec } from '../systems'
import { livingIsB, type PairDisplay } from '../systems/pairDisplay'
import { drawnShapeOf, nearestOf } from '../systems/pairOrbit'
import { WD_BASE_PX } from './closeRemnant'
import { Z0, lodGrow } from './closeup'
import { pairReachPx, pairStanding } from './pairMotion'
import type { PairDiscs } from './pairs'
import { pairRoles } from './selfKind'
import { GIANT_CORE_CAP_PX, GIANT_TONE, STAR_CORE_CAP_PX, starCorePx, starTone } from './stars'
import { CAGE_PX, CORE_MAX_SHARE, CORE_SHARE, DOT_CORE_SHARE, DOT_MIN_PX, DOT_PER_CORE, FULL_CORE_PX, PAIR_GAP_PX, ROOM_GAP_PX } from './swarmSize.constants'
import { drawnPlanetPx } from './planetSize'
import { SMALLEST_DISC_PX } from './star.constants'
import { companionSizeAt, drawnRadius, giantGrownOf } from './starSize'

/* What a swarmed star's plates are sized from: the body's radius in world units, its own disc at the system view (`base`: a star's, a giant's or a white dwarf's), its worlds (null on the map, where they are not looked up) and its companion. */
export interface SwarmedStar {
  radius: number
  base: number
  spec: Pick<SystemSpec, 'planets'> | null
  pair: PairDisplay | null
}

/* The bodies a swarm can stand round: the sim lets it go when its star becomes a neutron star or a hole, a few seconds after the body itself changed. */
export function holdsSwarm(kind: number): boolean {
  return kind === Kind.Star || kind === Kind.WhiteDwarf
}

/* A star's own disc at the system view: a white dwarf's (or a pair's dead primary), a giant's (which grows out of its star's by its `life`) or a star's; the suns of a pair have a star's size, giant or not. */
export function swarmBasePx(kind: number, flags: number, pair: PairDisplay | null, life = 1): number {
  if (kind === Kind.WhiteDwarf || (pair !== null && pairRoles(pair.stage).a === 'whiteDwarf')) {
    return WD_BASE_PX
  }
  return pair === null && (flags & Flag.Giant) !== 0 ? mix(STAR_CORE_CAP_PX, GIANT_CORE_CAP_PX, giantGrownOf(life)) : STAR_CORE_CAP_PX
}

/* The suns of a pair inside a swarm: the greater at the size its plates are laid round, as its close-up starts from; `size` is the body's own at this zoom, `giant` whether its living one is a giant. */
export function swarmedDiscs(pair: PairDisplay, zoom = Z0, size = Infinity, giant = false): PairDiscs {
  const held = Math.max(1, Math.min(STAR_CORE_CAP_PX, size))
  return { a: livingIsB(pair) ? SMALLEST_DISC_PX : held, b: giant && livingIsB(pair) ? held : Math.min(held, drawnRadius(companionSizeAt(pair, zoom))), giant }
}

/* The colour of the light inside the plates (0 to 1 along the star tones). */
export function swarmTone(dwarf: boolean, giant: boolean, mass: number): number {
  return dwarf ? 1 : giant ? GIANT_TONE : starTone(mass)
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/* The radius clear of every world: inside the innermost path at its nearest to the star, less the world's own disc. */
export function roomPx(spec: Pick<SystemSpec, 'planets'> | null, zoom: number): number {
  let room = Infinity
  if (spec === null) {
    return room
  }
  for (const p of spec.planets) {
    room = Math.min(room, drawnOrbitRadius(p.x * (1 - p.e)) * zoom - drawnPlanetPx(spec, p, zoom) - ROOM_GAP_PX)
  }
  return room
}

/* The room both suns of a close pair take round their common centre; it grows with the zoom as they part. */
function platedPairPx(pair: PairDisplay | null, core: number, zoom: number): number {
  if (pair === null || pair.regime !== 'close') {
    return 0
  }
  const discs = swarmedDiscs(pair)
  return pairReachPx(pairStanding(pair), zoom, { a: core, b: discs.b * lodGrow(zoom) }) + PAIR_GAP_PX
}

function cagePx(star: SwarmedStar, zoom: number): number {
  const floor = Math.max(CAGE_PX[0], star.base / CORE_MAX_SHARE)
  const companion = star.pair === null || star.pair.regime === 'close' ? Infinity : nearestOf(drawnShapeOf(star.pair)) * zoom - star.base - ROOM_GAP_PX
  return Math.max(floor, Math.min(Math.max(floor, CAGE_PX[1]), companion, roomPx(star.spec, zoom)))
}

/* The plates' radius at a zoom, `alpha` the system view's share there (systemViewAlpha): one curve from the dot on the map through the system view to the close-up, with no step in it. */
export function swarmRadiusPx(star: SwarmedStar, zoom: number, alpha: number): number {
  const { base } = star
  if (zoom <= Z0) {
    const dot = Math.max(DOT_MIN_PX, DOT_PER_CORE * starCorePx(star.radius * zoom))
    if (alpha <= 0) {
      return dot
    }
    return mix(dot, Math.max(cagePx(star, zoom), platedPairPx(star.pair, base, zoom)), Math.min(1, alpha))
  }
  const core = base * lodGrow(zoom)
  const full = FULL_CORE_PX / CORE_SHARE
  const t = Math.log(core / base) / Math.log(FULL_CORE_PX / base)
  const shell = t >= 1 ? core / CORE_SHARE : Math.exp(mix(Math.log(cagePx(star, Z0)), Math.log(full), t))
  return Math.max(shell, platedPairPx(star.pair, core, zoom))
}

/* How many of the star's radii the plates reach in its close-up, by which it is framed: a set share for one star, and round a close pair whatever holds both suns. */
export function shellOuter(base: number, pair: PairDisplay | null): number {
  return Math.max(1 / CORE_SHARE, platedPairPx(pair, base, Z0) / base)
}

/* No star's plates are larger than this at a zoom: the widest close pair's. */
export function platesBoundPx(zoom: number): number {
  return (BINARY.separation.close.max * Z0 + STAR_CORE_CAP_PX + PAIR_GAP_PX) * lodGrow(zoom)
}

/* The star's own radius inside plates of radius R: a share of the dot on the map, its own size in the system view. */
export function swarmCorePx(R: number, own: number, alpha: number): number {
  return mix(Math.min(own, DOT_CORE_SHARE * R), own, Math.min(1, Math.max(0, alpha)))
}
