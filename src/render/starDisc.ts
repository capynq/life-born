import { ACCRETION } from '../config'
import { Flag, Kind } from '../sim/bodies'
import { livingIsB, pairAt, type PairDisplay } from '../systems/pairDisplay'
import { Z0, lodGrow } from './closeup'
import { pairReachPx, pairStanding, type PairReach } from './pairMotion'
import type { PairDiscs } from './pairs'
import { PAIR_FROM_PX, SMALLEST_DISC_PX } from './star.constants'
import { companionSizeAt, drawnGiantRadius, drawnRadius, giantMostPx, giantSizeAt, onScreen, starSizeAt } from './starSize'
import { starCorePx } from './stars'
import { clampedRadiusPx } from './sceneMath'
import { lostWorldPx } from './smallBodies'
import type { BodyView } from './view'

/* The one owner of how large a star, or each sun of a pair, is drawn at a zoom: the map and the system view draw it, and the ring round it, the pointer, the name tags and the glass of a people read it from here. */

export type StarView = Pick<BodyView, 'radius' | 'flags' | 'mass' | 'age' | 'life' | 'id' | 'sysId' | 'pairStage' | 'pairMassA' | 'pairMassB' | 'pairSep' | 'rogueIdx' | 'pairs'>

const idAt = (view: StarView, i: number): number => view.id?.[i] ?? i
const scratch: PairDiscs = { a: 0, b: 0, giant: false }

/* Rounded for a round disc up to Z0; past it exact, to be grown first and rounded last (onScreen), as the close-up does. */
const shown = (px: number, zoom: number, round: (px: number) => number): number => (zoom > Z0 ? px : round(px))

/* The disc of the star at a view index, or of both suns of its pair. */
export function starDiscs(view: StarView, i: number, zoom: number, seed: number, pair: PairDisplay | null = pairAt(seed, view, i, idAt(view, i)), out: PairDiscs = scratch): PairDiscs {
  const size = Math.max(1, view.radius[i] * zoom)
  const age = view.age?.[i]
  const life = view.life?.[i] ?? 0
  const dead = pair !== null && livingIsB(pair)
  const mass = pair === null ? (view.mass?.[i] ?? ACCRETION.starMass) : dead ? pair.mB : pair.mA
  out.giant = ((view.flags?.[i] ?? 0) & Flag.Giant) !== 0
  out.b = 0
  if (out.giant) {
    out.a = shown(Math.min(giantMostPx(size, life), giantSizeAt(life, mass, zoom)), zoom, drawnGiantRadius)
    if (pair !== null && size < PAIR_FROM_PX) {
      return out
    }
  } else {
    const own = shown(starSizeAt(mass, zoom, age), zoom, drawnRadius)
    if (pair !== null && size < Math.min(PAIR_FROM_PX, own)) {
      out.a = starCorePx(size, own)
      return out
    }
    out.a = starCorePx(size, own)
  }
  if (dead) {
    out.b = out.a
    out.a = SMALLEST_DISC_PX
  } else if (pair !== null) {
    out.b = Math.max(1, Math.min(size, shown(companionSizeAt(pair, zoom, age), zoom, drawnRadius)))
  }
  return out
}

const reach: PairReach = { a: 0, b: 0 }

/* The radius on screen that holds a star as it is drawn, or both suns of a close pair: for its ring and for the pointer. */
export function starReachPx(view: StarView, i: number, zoom: number, seed: number): number {
  const pair = pairAt(seed, view, i, idAt(view, i))
  const discs = starDiscs(view, i, zoom, seed, pair)
  const grow = lodGrow(zoom)
  if (pair === null || discs.b === 0 || pair.regime !== 'close') {
    return onScreen(discs.a * grow, discs.giant)
  }
  const dead = livingIsB(pair)
  reach.a = onScreen(discs.a * grow, discs.giant && !dead)
  reach.b = onScreen(discs.b * grow, discs.giant && dead)
  return pairReachPx(view.pairs?.of(idAt(view, i))?.motion ?? pairStanding(pair), zoom, reach)
}

/* The radius on screen of any body as it is drawn. */
export function bodyDiscPx(view: StarView & Pick<BodyView, 'kind'>, i: number, zoom: number, seed: number): number {
  const kind = view.kind[i]
  if (kind === Kind.Planet && ((view.flags?.[i] ?? 0) & Flag.Rogue) !== 0) {
    return lostWorldPx(view, i, idAt(view, i), seed) * lodGrow(zoom)
  }
  return kind === Kind.Star ? starReachPx(view, i, zoom, seed) : clampedRadiusPx(kind, Math.max(1, view.radius[i] * zoom), zoom)
}
