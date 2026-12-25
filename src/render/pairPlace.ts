import { emptyPlaces, farthestOf, type PairShape } from '../systems/pairOrbit'
import { leadSunOf, type SunIndex } from '../systems/pairStars'
import type { SystemSpec } from '../systems/types'
import { systemReachWorld } from '../systems/reach'
import { frameZoomFor } from './camera'
import { Z0 } from './closeup'
import { pairNowOf, placeDiscs, type PairNow } from './pairNow'
import { PAIR_FRAME_MOST, PARTED_PX, SUNK_AS_ONE } from './pairPlace.constants'
import { starDiscs, type StarView } from './starDisc'
import { PAIR_FROM_PX } from './star.constants'
import { areOne } from './touchingShape'

/* Where one star of a pair is, or the pair as a whole, for all that looks at it: the follow, a flight, the wheel, a mark, a close-up (LB-137). */

export interface PairAsk {
  /* The star, or none for the pair as a whole, which the wheel leads into `lead`: the star that shines, unless one is named. */
  sun?: SunIndex | undefined
  lead?: SunIndex | undefined
  zoom: number
  seed: number
  t: number
  spec: SystemSpec
}

const places = emptyPlaces()
const discs = { a: 0, b: 0, giant: false }
const reach = { a: 0, b: 0 }

/* A far pair is one dot on its body, and that dot is A by the time B steps out of it: the share of its true places it is drawn at. */
export function partedShare(view: Pick<StarView, 'radius'>, i: number, zoom: number): number {
  return Math.min(1, Math.max(0, (view.radius[i] * zoom - 1) / (PAIR_FROM_PX - 1)))
}

/* How far from the middle of a pair its two paths and its worlds reach. Worlds of a close pair circle both, others A. */
export function pairReachWorld(spec: PairAsk['spec'], shape: PairShape, close: boolean): number {
  const worlds = systemReachWorld(spec)
  const far = farthestOf(shape)
  return Math.max(far * (1 - shape.shareA), close ? Math.max(worlds, far * shape.shareA) : far * shape.shareA + worlds)
}

/* The zoom that shows a pair as a whole in a view whose shorter side is `span`. */
export function pairFrameZoom(spec: PairAsk['spec'], shape: PairShape, close: boolean, span: number): number {
  return Math.min(PAIR_FRAME_MOST, frameZoomFor(spec, pairReachWorld(spec, shape, close), span))
}

/* How far the middle of the view has gone from the common centre to the star a close-up of the pair will be of: none up to the zoom that frames the pair, all of it at Z0, and on the way that star only ever nears the middle. */
export function leadShare(zoom: number, from: number): number {
  if (zoom >= Z0 || zoom <= from) {
    return zoom >= Z0 ? 1 : 0
  }
  return 1 - ((1 - Math.log(zoom / from) / Math.log(Z0 / from)) * from) / zoom
}

/* Where one star of a pair is drawn in a view its book has moved, at the zoom of its `places`. */
export function drawnSunInto(out: { x: number; y: number }, now: PairNow, view: Pick<StarView, 'radius'> & { x: ArrayLike<number>; y: ArrayLike<number> }, i: number, zoom: number, sun: SunIndex): { x: number; y: number } {
  const share = partedShare(view, i, zoom)
  out.x = view.x[i] - now.dx + (sun === 0 ? now.places.ax : now.places.bx) * share
  out.y = view.y[i] - now.dy + (sun === 0 ? now.places.ay : now.places.by) * share
  return out
}

/* Whether the two are drawn as two stars that can be told apart. Two that share a skin are one. */
export function sunsParted(now: PairNow | undefined, view: Pick<StarView, 'radius'>, i: number, zoom: number): now is PairNow {
  return now !== undefined && now.discs.b !== 0 && now.motion.sunk < SUNK_AS_ONE && !areOne(now.motion.joined) && now.places.sep * partedShare(view, i, zoom) * zoom >= PARTED_PX
}

export function pairStarPlace(out: { x: number; y: number }, view: StarView & { x: ArrayLike<number>; y: ArrayLike<number> }, i: number, id: number, ask: PairAsk): PairNow | null {
  const { zoom, seed, t, spec, sun } = ask
  out.x = view.x[i]
  out.y = view.y[i]
  const now = pairNowOf(view, i, id, zoom, seed, t)
  if (now === null) {
    return null
  }
  const { pair, motion } = now
  starDiscs(view, i, zoom, seed, pair, discs)
  placeDiscs(now, zoom, discs, reach, places)
  const star = sun ?? ask.lead ?? leadSunOf(pair)
  /* A view of either of two that have joined holds both, so it does not swing with them. */
  const share = partedShare(view, i, zoom) * (1 - motion.joined) * (sun === undefined ? leadShare(zoom, pairFrameZoom(spec, motion.shape, pair.regime === 'close', view.pairs?.span ?? 0)) : 1)
  out.x += (star === 0 ? places.ax : places.bx) * share - now.dx
  out.y += (star === 0 ? places.ay : places.by) * share - now.dy
  return now
}
