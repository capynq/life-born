import type { Family } from '../ships/family'
import { ROLE } from '../ships/inks'
import { box, cutPieces, piece, Shelf, stepOf, type Picture, type Piece } from '../ships/polyPicture'
import { TURNS } from '../ships/ships.constants'
import { ARM, ARMS, BIG_FORE, BIG_WIDE, RAIL_AFT, RAIL_FORE, SHARES, SLIP_WIDE, SUNS, YARDS_KEPT } from './yards.constants'

/* The plan of a yard (LB-143, step 9): slips side by side, open ahead, on one beam behind the sterns. The first lies on the way the builders leave by, the others beside it, the big one for a colony ship outermost on the left. */

const { dark, hull, trim, panel, lamp, cargoA, cargoB } = ROLE

/* How far each part of the yard has come in, 0 to 1. */
export interface Shares {
  slips: readonly number[]
  big: number
}

export interface Layout {
  /* The middle of each slip and of the big one, right of the first. */
  slips: readonly number[]
  big: number
  /* The outermost rails. */
  left: number
  right: number
}

const shelf = new Shelf(YARDS_KEPT)
export const forgetYardPlans = (): void => shelf.clear()

/* Where all of it lies; `ratio` is a colony ship's length over a builder's. */
export function layoutOf({ slips, big }: Shares, ratio: number): Layout {
  const half = (SLIP_WIDE / 2) * slips[0]
  const right = half + SLIP_WIDE * slips[1]
  const left = -half - SLIP_WIDE * slips[2]
  const wide = BIG_WIDE * ratio * big
  return { slips: [0, half + (SLIP_WIDE / 2) * slips[1], -half - (SLIP_WIDE / 2) * slips[2]], big: left - wide / 2, left: left - wide, right }
}

function rail(out: Piece[], y: number, fore: number, inward: readonly number[], arm: number): void {
  out.push(piece(dark, [fore, y, RAIL_AFT, y]))
  for (const side of inward) {
    for (const x of ARMS) {
      const at = fore + (1 - fore) * x
      out.push(piece(dark, [at, y, at, y + side * arm], false, 12))
    }
  }
  out.push(piece(lamp, [fore, y], false, 9))
}

function piecesOf(s: Shares, ratio: number): Piece[] {
  const at = layoutOf(s, ratio)
  const half = (SLIP_WIDE / 2) * s.slips[0]
  const out: Piece[] = []
  if (s.big > 0) {
    const fore = 1 - (1 + BIG_FORE) * ratio * s.big
    const inner = at.left + BIG_WIDE * ratio * s.big
    rail(out, at.left, fore, [1], ARM * ratio * 1.4)
    rail(out, inner, fore, s.slips[0] > 0 ? [1, -1] : [-1], ARM * ratio * 1.4)
  }
  if (s.slips[0] > 0) {
    const fore = 1 - (1 + RAIL_FORE) * s.slips[0]
    rail(out, half, fore, s.slips[1] > 0 ? [-1, 1] : [-1], ARM)
    if (s.big <= 0 || s.slips[2] > 0) {
      rail(out, -half, fore, s.slips[2] > 0 ? [-1, 1] : [1], ARM)
    }
  }
  if (s.slips[1] > 0) {
    rail(out, at.right, 1 - (1 + RAIL_FORE) * s.slips[1], [-1], ARM)
  }
  if (s.slips[2] > 0 && s.big <= 0) {
    rail(out, -half - SLIP_WIDE * s.slips[2], 1 - (1 + RAIL_FORE) * s.slips[2], [1], ARM)
  }
  const mid = (at.left + at.right) / 2
  out.push(piece(hull, box(RAIL_AFT, RAIL_AFT + 0.1, at.left - 0.03, at.right + 0.03)))
  out.push(piece(panel, box(RAIL_AFT + 0.02, RAIL_AFT + 0.24, at.left - 0.36, at.left - 0.08), false, 9), piece(panel, box(RAIL_AFT + 0.02, RAIL_AFT + 0.24, at.right + 0.08, at.right + 0.36), false, 9))
  out.push(piece(hull, box(RAIL_AFT - 0.02, RAIL_AFT + 0.34, mid - 0.2, mid + 0.2)), piece(trim, box(RAIL_AFT + 0.1, RAIL_AFT + 0.22, mid - 0.2, mid + 0.2)))
  out.push(piece(lamp, [RAIL_AFT + 0.28, mid - 0.09], false, 12), piece(lamp, [RAIL_AFT + 0.28, mid + 0.09], false, 12))
  out.push(piece(cargoA, box(RAIL_AFT + 0.12, RAIL_AFT + 0.26, mid + 0.26, mid + 0.42), false, 12), piece(cargoB, box(RAIL_AFT + 0.12, RAIL_AFT + 0.22, mid - 0.42, mid - 0.27), false, 12))
  return out
}

const step = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * SHARES)

/* The yard's picture round the middle of its first slip's ship, `len` long. */
export function yardPicture(f: Family, shares: Shares, len: number, big: number, heading: number, light: number): Picture {
  const px = Math.round(len)
  const steps = shares.slips.map(step)
  const ratio = Math.round((8 * big) / len) / 8
  const turn = stepOf(heading, TURNS)
  const sun = stepOf(light, SUNS)
  return shelf.get(`${f.metal}.${f.hue}|${px}|${ratio}|${steps.join('.')}.${step(shares.big)}`, `${turn}|${sun}`, () => cutPieces(piecesOf({ slips: steps.map((s) => s / SHARES), big: step(shares.big) / SHARES }, ratio), px, turn, sun, SUNS, f))
}
