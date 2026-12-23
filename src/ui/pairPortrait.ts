import { emptyPlaces, meanOnPath, pairPathOf, pairPlacesInto, type PairPlaces, type PairShape } from '../systems/pairOrbit'
import { FLOW_DOT_EVERY, FLOW_INK, PAIR_DISC_SHARE, PAIR_FRAME_MARGIN, PAIR_ROOM, PAIR_SUNK, PATH_DOT_EVERY, PATH_INK, WAY_STEPS } from './pairPortrait.constants'
import { put } from './portraitPaint'

/* How the two stars of a pair go round now: the shape of their path, where on it they are, and whether gas flows from B to A or both share one cloud. */
export interface PairTurn extends Omit<PairShape, 'a'> {
  mean: number
  flow: boolean
  sunk: boolean
}

export interface PairSpots {
  ax: number
  ay: number
  bx: number
  by: number
  ra: number
  rb: number
}

const places: PairPlaces = emptyPlaces()
const shape: PairShape = { a: 0, e: 0, omega: 0, shareA: 0.5 }

/* The path as it fits the frame, rounder where the discs would meet at its nearest, as on the map. */
function fit(turn: PairTurn, rA: number, rB: number, half: number, k: number): { ra: number; rb: number } {
  const s = Math.min(k, (PAIR_DISC_SHARE * half) / (rA + rB))
  const [ra, rb] = [rA * s, rB * s]
  const least = turn.sunk ? PAIR_SUNK * (ra + rb) : ra + rb + PAIR_ROOM * k
  const far = turn.sunk ? least : Math.max(least, Math.min((half - ra) / turn.shareA, (half - rb) / (1 - turn.shareA)))
  const near = Math.max(least, (far * (1 - turn.e)) / (1 + turn.e))
  shape.a = (far + near) / 2
  shape.e = (far - near) / (far + near)
  shape.omega = turn.omega
  shape.shareA = turn.shareA
  return { ra, rb }
}

/* Where both stand in a square picture of `art` pixels, on whole ones, so it is drawn anew only when one has moved by a pixel. Radii are for a 48-pixel frame, `k` the picture's size against it. */
export function pairSpotsOf(turn: PairTurn, rA: number, rB: number, art: number, k: number): PairSpots {
  const { ra, rb } = fit(turn, rA, rB, art / 2 - PAIR_FRAME_MARGIN * k, k)
  const p = pairPlacesInto(places, shape, meanOnPath(turn.mean, turn.e, shape.e))
  const at = (v: number): number => Math.round(art / 2 + v)
  return { ax: at(p.ax), ay: at(p.ay), bx: at(p.bx), by: at(p.by), ra, rb }
}

/* The way from A to B, in steps, for a pair inside one swarm: it turns there as it does, too close for a path. */
export function pairWayOf(turn: PairTurn): number {
  shape.a = 1
  shape.e = turn.e
  shape.omega = turn.omega
  shape.shareA = turn.shareA
  const p = pairPlacesInto(places, shape, meanOnPath(turn.mean, turn.e, turn.e))
  const step = (2 * Math.PI) / WAY_STEPS
  return Math.round(Math.atan2(p.by - p.ay, p.bx - p.ax) / step) * step
}

/* Under the stars: the paths both go on, dim, and the gas on its way from one to the other. */
export function paintPairPaths(turn: PairTurn, rA: number, rB: number, px: Uint8ClampedArray, art: number, k: number): void {
  const spots = pairSpotsOf(turn, rA, rB, art, k)
  const dot = (x: number, y: number, rgb: readonly number[]): void => {
    const [col, row] = [Math.round(x), Math.round(y)]
    if (col >= 0 && row >= 0 && col < art && row < art) {
      put(px, (row * art + col) * 4, rgb, 1)
    }
  }
  if (!turn.sunk) {
    const path = pairPathOf(shape.e, shape.omega)
    for (const share of [-shape.shareA, 1 - shape.shareA]) {
      let run = PATH_DOT_EVERY
      for (let n = 1; n < path.x.length; n++) {
        run += Math.hypot(path.x[n] - path.x[n - 1], path.y[n] - path.y[n - 1]) * shape.a * Math.abs(share)
        if (run >= PATH_DOT_EVERY) {
          run -= PATH_DOT_EVERY
          dot(art / 2 + path.x[n] * shape.a * share, art / 2 + path.y[n] * shape.a * share, PATH_INK)
        }
      }
    }
  }
  if (turn.flow) {
    const [dx, dy] = [spots.ax - spots.bx, spots.ay - spots.by]
    const length = Math.hypot(dx, dy)
    for (let d = 0; d < length; d += FLOW_DOT_EVERY) {
      dot(spots.bx + (dx * d) / length, spots.by + (dy * d) / length, FLOW_INK)
    }
  }
}
