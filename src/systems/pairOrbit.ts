import { BINARY } from '../config'
import { stableRange } from './binary'
import { AU_PER_X, WORLD_PER_X } from './constants'
import { drawnOrbitRadius } from './drawn'
import { solveKepler, wrapAngle } from './kepler'
import { pairPeriod, pairPhase, type PairDisplay } from './pairDisplay'
import { PAIR_KEEP_OUT, PAIR_PATH_SAMPLES, PLANET_ECC_MOST, SHRUNK_FROM } from './pairOrbit.constants'
import { GAME_MASS_PER_SUN } from './star'

/* Two stars on Kepler ellipses round their common centre, which is the sim's one body (LB-137). The path of B as seen from A is one ellipse with a focus at A; each star runs the same ellipse about the centre, turned half round for A and scaled by the other's share of the mass. So everything here is one ellipse and one share. Where in its orbit a pair is comes in as a mean anomaly: the clock's is pairAnomaly, the drawn one is pairMotion's. */

export interface PairShape {
  /* Half the long axis of B's path as seen from A. */
  a: number
  e: number
  omega: number
  /* A's part of the distance between them: mB / (mA + mB). */
  shareA: number
}

/* Offsets from the body, the distance between the stars and the unit vector from A to B, in the units of the shape. `cx`, `cy`: what the planets circle. */
export interface PairPlaces {
  ax: number
  ay: number
  bx: number
  by: number
  cx: number
  cy: number
  sep: number
  ux: number
  uy: number
}

export interface PairSpeeds {
  avx: number
  avy: number
  bvx: number
  bvy: number
}

/* B's path as seen from A for a half axis of 1, with the mean anomaly of each step. Star A is at -shareA of it, B at 1 - shareA. */
export interface PairPath {
  x: Float32Array
  y: Float32Array
  mean: Float32Array
}

const TAU = 2 * Math.PI

export function emptyPlaces(): PairPlaces {
  return { ax: 0, ay: 0, bx: 0, by: 0, cx: 0, cy: 0, sep: 0, ux: 1, uy: 0 }
}

export function emptySpeeds(): PairSpeeds {
  return { avx: 0, avy: 0, bvx: 0, bvy: 0 }
}

/* The mean anomaly at time `t`, from -pi to pi. Its period is set at birth, so nothing that happens to the pair makes it jump. */
export function pairAnomaly(pair: PairDisplay, t: number): number {
  return wrapAngle(pairPhase(pair, t))
}

/* Radians of mean anomaly per second of the planets' clock. */
export function pairMotionRate(pair: PairDisplay): number {
  return TAU / pairPeriod(pair)
}

export function shareOfA(pair: Pick<PairDisplay, 'mA' | 'mB'>): number {
  const total = pair.mA + pair.mB
  return total > 0 ? pair.mB / total : 0.5
}

/* Whether the two have spiralled together inside a common envelope, which also rounds their path. */
export function isShrunk(pair: Pick<PairDisplay, 'sep' | 'a0'>): boolean {
  return pair.sep < pair.a0 * SHRUNK_FROM
}

/* The pair as it is, in x units: for distances in words and for the light one star throws on the other's worlds. */
export function trueShapeOf(pair: PairDisplay): PairShape {
  return { a: pair.sep, e: isShrunk(pair) ? 0 : pair.e, omega: pair.omega, shareA: shareOfA(pair) }
}

/* How far from A, in drawn world units, the paths of its worlds can reach: the widest stable one at its farthest. */
export function worldsReach(a0: number, e: number): number {
  return drawnOrbitRadius(BINARY.sTypeFactor * a0 * (1 - e) * (1 + PLANET_ECC_MOST))
}

/* The pair as it is drawn, in world units. A close pair keeps its true distance, as its planets' paths leave it far more room than it needs. Any other takes the planets' square-root law at its half axis and then keeps its true shape, where the planets' paths are bent by that law point by point: so equal areas and the focus hold on the screen. It is drawn wider where B would else dip into the paths round A. */
export function drawnShapeOf(pair: PairDisplay): PairShape {
  const shape = trueShapeOf(pair)
  if (pair.regime === 'close') {
    shape.a *= WORLD_PER_X
    return shape
  }
  shape.a = drawnOrbitRadius(pair.sep)
  if (!isShrunk(pair)) {
    shape.a = Math.max(shape.a, (worldsReach(pair.a0, pair.e) + PAIR_KEEP_OUT) / (1 - pair.e))
  }
  return shape
}

export function nearestOf(shape: Pick<PairShape, 'a' | 'e'>): number {
  return shape.a * (1 - shape.e)
}

export function farthestOf(shape: Pick<PairShape, 'a' | 'e'>): number {
  return shape.a * (1 + shape.e)
}

/* Where both stars are at mean anomaly `mean`. `aroundA`: the planets circle A, not the pair. */
export function pairPlacesInto(out: PairPlaces, shape: PairShape, mean: number, aroundA = false): PairPlaces {
  const { a, e, shareA } = shape
  const E = solveKepler(mean, e)
  const px = Math.cos(E) - e
  const py = Math.sqrt(1 - e * e) * Math.sin(E)
  const c = Math.cos(shape.omega)
  const s = Math.sin(shape.omega)
  const far = 1 - e * Math.cos(E)
  out.ux = (px * c - py * s) / far
  out.uy = (px * s + py * c) / far
  out.sep = a * far
  out.ax = -out.ux * out.sep * shareA
  out.ay = -out.uy * out.sep * shareA
  out.bx = out.ux * out.sep * (1 - shareA)
  out.by = out.uy * out.sep * (1 - shareA)
  out.cx = aroundA ? out.ax : 0
  out.cy = aroundA ? out.ay : 0
  return out
}

/* How fast both move, per second of a clock on which the mean anomaly runs at `rate`. */
export function pairSpeedsInto(out: PairSpeeds, shape: PairShape, mean: number, rate: number): PairSpeeds {
  const { e, shareA } = shape
  const E = solveKepler(mean, e)
  const k = (shape.a * rate) / (1 - e * Math.cos(E))
  const px = -k * Math.sin(E)
  const py = k * Math.sqrt(1 - e * e) * Math.cos(E)
  const c = Math.cos(shape.omega)
  const s = Math.sin(shape.omega)
  const vx = px * c - py * s
  const vy = px * s + py * c
  out.avx = -vx * shareA
  out.avy = -vy * shareA
  out.bvx = vx * (1 - shareA)
  out.bvy = vy * (1 - shareA)
  return out
}

/* The path a shape is drawn on where its stars must stay `least` apart at their nearest: the same one while it has the room, else a rounder one of the same width, and at the smallest a circle of `least`. It is an ellipse about the common centre at every zoom, and far off a long path does not grow out of its place to keep two dots clear. */
export function clearShapeInto(out: PairShape, shape: PairShape, least: number): PairShape {
  out.a = Math.max(shape.a, least)
  out.e = Math.min(shape.e, Math.max(0, 1 - least / out.a))
  out.omega = shape.omega
  out.shareA = shape.shareA
  return out
}

/* The mean anomaly at which a star on a path of eccentricity `to` lies in the direction it has at `mean` on one of `from`: a path that zoom rounds must not swing its stars round. */
export function meanOnPath(mean: number, from: number, to: number): number {
  if (from === to) {
    return mean
  }
  const E = solveKepler(mean, from)
  const x = Math.cos(E) - from
  const y = Math.sqrt(1 - from * from) * Math.sin(E)
  const F = Math.atan2(Math.sqrt(1 - to * to) * y, x + to * Math.hypot(x, y))
  return F - to * Math.sin(F)
}

/* Whether a belt can last: clear of B's pull round A, or outside a close pair, as a planet must be. */
export function pairKeepsBelt(pair: PairDisplay, belt: { x0: number; x1: number }): boolean {
  const range = stableRange(pair.a0, pair.e, pair.regime)
  return belt.x0 > range.minX && belt.x1 < range.maxX
}

export function pairPathOf(e: number, omega: number): PairPath {
  const x = new Float32Array(PAIR_PATH_SAMPLES + 1)
  const y = new Float32Array(PAIR_PATH_SAMPLES + 1)
  const mean = new Float32Array(PAIR_PATH_SAMPLES + 1)
  const c = Math.cos(omega)
  const s = Math.sin(omega)
  const b = Math.sqrt(1 - e * e)
  for (let k = 0; k <= PAIR_PATH_SAMPLES; k++) {
    const E = (TAU * k) / PAIR_PATH_SAMPLES
    const px = Math.cos(E) - e
    const py = b * Math.sin(E)
    x[k] = px * c - py * s
    y[k] = px * s + py * c
    mean[k] = E - e * Math.sin(E)
  }
  return { x, y, mean }
}

/* The distance between the stars at mean anomaly `mean`, in AU, and the years one turn takes by Kepler's third law: what the card says. */
export function pairDistanceAU(pair: PairDisplay, mean: number): number {
  const { a, e } = trueShapeOf(pair)
  return a * AU_PER_X * (1 - e * Math.cos(solveKepler(mean, e)))
}

export function pairYears(pair: PairDisplay): number {
  const suns = (pair.mA + pair.mB) / GAME_MASS_PER_SUN
  return suns > 0 ? Math.sqrt(Math.pow(pair.sep * AU_PER_X, 3) / suns) : 0
}
