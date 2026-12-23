import { pairAt, type PairDisplay } from '../systems/pairDisplay'
import { emptyPlaces, type PairPlaces } from '../systems/pairOrbit'
import { leadSunOf, pairStarOf, type PairStar } from '../systems/pairStars'
import { Flag } from '../sim/bodies'
import { SYSTEM_PAIR_MIN_ALPHA } from './sceneMath'
import { systemViewAlpha } from './camera'
import { ART_SCALE } from '../config'
import { lodGrow } from './closeup'
import { newPairMotion, pairDrawnInto, type PairMotion, type PairReach } from './pairMotion'
import type { PairDiscs } from './pairs'
import { starDiscs, type StarView } from './starDisc'
import { onScreen } from './starSize'
import type { Ghost, Stray } from './strays'

/* A pair as it is drawn now (LB-137). A view holds a pair at the middle of its planets' paths: A of a mid or wide pair, the common centre of a close one. The page's PairBook moves it there once a frame and keeps its motion; `places` are from the common centre, in world units, so that centre is the view's place less `cx`, `cy`, and from afar, where the pair is not moved all the way, less `dx`, `dy`. */
export interface PairNow {
  id: number
  pair: PairDisplay
  motion: PairMotion
  /* Filled by placePair for the zoom `at`, NaN when the motion has moved on since. */
  places: PairPlaces
  discs: PairDiscs
  reach: PairReach
  at: number
  /* How far the view was moved from the pair's body, 0 where no book moved it. */
  dx: number
  dy: number
}

export interface PairsNow {
  of(id: number): PairNow | undefined
  /* What the view was stepped for: the zoom and the shorter side of the whole view. */
  readonly zoom: number
  readonly span: number
  /* Bodies that pairs left, by id, while they are on the way to where the sim has them (strays.ts). */
  readonly strays?: ReadonlyMap<number, Stray>
  /* Stars of pairs that left no body, where they are in the world. */
  readonly gone?: readonly Ghost[]
}

/* The share of a pair's own motion that a zoom shows: none on the map, all of it in the system view. */
export function pairOpenAt(zoom: number): number {
  return Math.min(1, systemViewAlpha(zoom * ART_SCALE) / SYSTEM_PAIR_MIN_ALPHA)
}

export function newPairNow(id: number, pair: PairDisplay, t: number, moving: boolean): PairNow {
  return { id, pair, motion: newPairMotion(pair, t, moving), places: emptyPlaces(), discs: { a: 0, b: 0, giant: false }, reach: { a: 0, b: 0 }, at: Number.NaN, dx: 0, dy: 0 }
}

/* The pair of the star at a view index as the page's book holds it, or, where no book follows it (a lab, a pair out of view), as it would stand at `t`. */
export function pairNowOf(view: StarView, i: number, id: number, zoom: number, seed: number, t: number): PairNow | null {
  const held = view.pairs?.of(id)
  if (held !== undefined) {
    return held
  }
  const pair = pairAt(seed, view, i, id)
  return pair === null ? null : newPairNow(id, pair, t, pairOpenAt(zoom) > 0)
}

/* Both discs on screen, grown past Z0. */
export function pairReachInto(out: PairReach, { a, b, giant }: PairDiscs, pair: PairDisplay, ppw: number): PairReach {
  const grow = lodGrow(ppw)
  const lead = leadSunOf(pair)
  out.a = onScreen(a * grow, giant && lead === 0)
  out.b = onScreen(b * grow, giant && lead === 1)
  return out
}

/* Where its two stars are at a zoom, one dot or two; false where the pair is one dot, which stands for A. */
export function placePair(now: PairNow, view: StarView, i: number, zoom: number, seed: number): boolean {
  if (now.at !== zoom) {
    now.at = zoom
    starDiscs(view, i, zoom, seed, now.pair, now.discs)
    placeDiscs(now, zoom, now.discs, now.reach, now.places)
  }
  return now.discs.b !== 0
}

/* The same two stars with other discs, as inside a swarm's plates. */
export function placeDiscs({ motion, pair }: Pick<PairNow, 'motion' | 'pair'>, zoom: number, discs: PairDiscs, reach: PairReach, out: PairPlaces): PairPlaces {
  return pairDrawnInto(out, motion, pair, zoom, pairReachInto(reach, discs, pair, zoom))
}

export function pairStarsOf(view: StarView, i: number, pair: PairDisplay): readonly [PairStar, PairStar] {
  const body = { age: view.age?.[i] ?? 0, life: view.life?.[i] ?? 0, giant: ((view.flags?.[i] ?? 0) & Flag.Giant) !== 0 }
  return [pairStarOf(pair, 0, body), pairStarOf(pair, 1, body)]
}
