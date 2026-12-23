import type { PairDisplay } from '../systems/pairDisplay'
import { clearShapeInto, drawnShapeOf, emptyPlaces, farthestOf, meanOnPath, pairAnomaly, pairMotionRate, pairPlacesInto, type PairPlaces, type PairShape } from '../systems/pairOrbit'
import { lodGrow } from './closeup'
import { CALM_FROM, CALM_TO, CATCH_EASE_S, CATCH_RATE, ENVELOPE_SHARE, LAG_NIL, PAIR_GAP_CLOSE_PX, PAIR_GAP_FLOW_PX, PAIR_GAP_PX, PAIR_STEP_MOST_S, RATE_EASE_S, SHAPE_EASE_S, SHAPE_NIL, STILL_RUN } from './pairMotion.constants'

/* What a pair on screen carries from frame to frame (LB-137): how far its drawn turn lags the true one, and its shape on the way to the one it has now. The geometry itself is systems/pairOrbit.ts. */

const TAU = 2 * Math.PI

export interface PairMotion {
  /* The mean anomaly it is drawn at. */
  mean: number
  /* Drawn less true, over -2 pi to 0: a pair that lags goes on forward. */
  lag: number
  /* True turns a wall second, smoothed, and the share of the true motion that is drawn: 0 where it stands. */
  turns: number
  run: number
  /* The clock at the last step. */
  t: number
  shape: PairShape
  /* 0 for two stars apart, 1 inside a common envelope. */
  sunk: number
  /* The room kept between their discs, art pixels. */
  gap: number
  /* Its shape is the one it has now, so while it stands no step changes it. */
  settled: boolean
  /* Left unstepped since: only `mean` holds. */
  asleep: boolean
}

export interface PairStep {
  /* The planets' clock now, and the wall seconds since the last step. */
  t: number
  wall: number
  /* The share of the system view that is open: at 0, on the map, a pair stands still. */
  open: number
  /* Reduced motion: nothing eases, and a pair that stood is in its true place at once. */
  still?: boolean
  /* The clock at the step before, for a pair that slept through it. */
  from?: number
}

const sunkOf = (pair: PairDisplay): number => (pair.stage === 'commonEnvelope' ? 1 : 0)
const gapOf = (pair: PairDisplay): number => (pair.stage === 'accreting' ? PAIR_GAP_FLOW_PX : pair.regime === 'close' ? PAIR_GAP_CLOSE_PX : PAIR_GAP_PX)
const wrapLag = (lag: number): number => lag - TAU * Math.ceil(lag / TAU)
const ease = (dt: number, over: number): number => 1 - Math.exp(-dt / over)

/* A pair not seen before stands where its birth put it, as every pair on the map does. */
export function newPairMotion(pair: PairDisplay, t: number, trueNow = false): PairMotion {
  const lag = trueNow ? 0 : wrapLag(pair.m0 - pairAnomaly(pair, t))
  return { mean: pairAnomaly(pair, t) + lag, lag, turns: 0, run: trueNow ? 1 : 0, t, ...pairStanding(pair), settled: true, asleep: false }
}

/* The share of a turn rate that is drawn. */
export function calmShare(turns: number): number {
  const t = Math.min(1, Math.max(0, (turns - CALM_FROM) / (CALM_TO - CALM_FROM)))
  return 1 - t * t * (3 - 2 * t)
}

function stepShape(m: PairMotion, pair: PairDisplay, k: number): void {
  const to = drawnShapeOf(pair)
  const { shape } = m
  shape.a += (to.a - shape.a) * k
  shape.e += (to.e - shape.e) * k
  shape.shareA += (to.shareA - shape.shareA) * k
  shape.omega = to.omega
  m.sunk += (sunkOf(pair) - m.sunk) * k
  m.gap += (gapOf(pair) - m.gap) * k
  m.settled = Math.abs(to.a - shape.a) + Math.abs(to.e - shape.e) + Math.abs(to.shareA - shape.shareA) + Math.abs(sunkOf(pair) - m.sunk) + Math.abs(gapOf(pair) - m.gap) < SHAPE_NIL
}

/* Takes up a pair that was left standing: `from` is the clock one step ago. */
function wakePairMotion(m: PairMotion, pair: PairDisplay, from: number, moved: number, dt: number): void {
  m.asleep = false
  m.lag = wrapLag(m.mean - pairAnomaly(pair, from))
  m.turns = dt > 0 ? Math.abs(moved) / TAU / dt : m.turns
}

/* One drawn frame. While the clock stands nothing moves. */
export function stepPairMotion(m: PairMotion, pair: PairDisplay, { t, wall, open, still = false, from = m.t }: PairStep): PairMotion {
  const gone = t - (m.asleep ? from : m.t)
  m.t = t
  const dt = Math.min(PAIR_STEP_MOST_S, Math.max(0, wall))
  if (m.asleep) {
    wakePairMotion(m, pair, from, gone * pairMotionRate(pair), dt)
  }
  if (gone !== 0 && dt > 0) {
    const moved = gone * pairMotionRate(pair)
    m.turns += (Math.abs(moved) / TAU / dt - m.turns) * ease(dt, RATE_EASE_S)
    m.run = Math.min(1, Math.max(0, open)) * calmShare(m.turns)
    const held = m.lag - moved * (1 - m.run)
    /* A clock that steps back a little must not send it round again. */
    m.lag = moved > 0 ? wrapLag(held) : Math.min(0, held)
    m.lag += m.run * Math.min(CATCH_RATE * dt, -m.lag * ease(dt, CATCH_EASE_S))
    if (m.run > 0 && (m.lag > -LAG_NIL || (still && m.run >= STILL_RUN))) {
      m.lag = 0
    }
    stepShape(m, pair, still ? 1 : ease(dt, SHAPE_EASE_S))
  }
  m.mean = pairAnomaly(pair, t) + m.lag
  return m
}

/* Discs of both stars on screen, at the zoom they are drawn at. */
export interface PairReach {
  a: number
  b: number
}

const aimed = emptyPlaces()
const fitted: PairShape = { a: 0, e: 0, omega: 0, shareA: 0.5 }

/* The path a pair is drawn on at a zoom (`ppw`, art pixels a world unit), in world units: rounder where the discs would meet at its nearest; a pair in one envelope is as near as its gas is, whatever its path. Past Z0 the room between the discs grows with them, so nothing shifts. */
export function pairShapeAt({ shape, sunk, gap }: Pick<PairMotion, 'shape' | 'sunk' | 'gap'>, ppw: number, { a, b }: PairReach, out: PairShape = fitted): PairShape {
  clearShapeInto(out, shape, (a + b + gap * lodGrow(ppw)) / ppw)
  if (sunk > 0) {
    out.a += ((ENVELOPE_SHARE * (a + b)) / ppw - out.a) * sunk
    out.e *= 1 - sunk
  }
  return out
}

/* Where on that path the stars are: in the direction the true path gives, so zoom moves them nearer or farther and never round. Equal areas hold exactly once the true path has the room it needs. */
export function pairMeanAt(m: Pick<PairMotion, 'mean' | 'shape'>, drawn: Pick<PairShape, 'e'>): number {
  return meanOnPath(m.mean, m.shape.e, drawn.e)
}

/* The one answer to where both stars and the middle of the planets' paths are, in world units from the body: the map, the system view, close-ups, the pointer, the follow, marks, craft and tags all ask here. */
export function pairDrawnInto(out: PairPlaces, m: PairMotion, pair: PairDisplay, ppw: number, discs: PairReach): PairPlaces {
  const drawn = pairShapeAt(m, ppw, discs)
  return pairPlacesInto(out, drawn, pairMeanAt(m, drawn), pair.regime !== 'close')
}

/* The way from A to B at a moment of the planets' clock. */
export function pairBearing(pair: PairDisplay, t: number): number {
  const { ux, uy } = pairPlacesInto(aimed, drawnShapeOf(pair), pairAnomaly(pair, t))
  return Math.atan2(uy, ux)
}

/* How far from the common centre, on screen, the farther of the two discs can reach, whatever the time. */
export function pairReachPx(m: Pick<PairMotion, 'shape' | 'sunk' | 'gap'>, ppw: number, discs: PairReach): number {
  const drawn = pairShapeAt(m, ppw, discs)
  const far = farthestOf(drawn) * ppw
  return Math.max(far * drawn.shareA + discs.a, far * (1 - drawn.shareA) + discs.b)
}

/* A pair's shape with nothing of a motion in it: what sizes are set by where no one follows it from frame to frame. */
export function pairStanding(pair: PairDisplay): Pick<PairMotion, 'shape' | 'sunk' | 'gap'> {
  return { shape: drawnShapeOf(pair), sunk: sunkOf(pair), gap: gapOf(pair) }
}
