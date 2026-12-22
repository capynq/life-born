import { civDraw } from '../../engine/civClock'
import { CIV, SALT } from './config'

const SCALE = 1 / 4294967296

/* Keyed draws for the civ model: every draw is a hash of (seed, civ or sysId, year, salt), so it never depends on how keys or steps were grouped. A uniform in (0, 1), never 0. */
export function unit(seed: number, id: number, year: number, salt: number): number {
  return (civDraw(seed, id, year, salt) + 0.5) * SCALE
}

export function between(seed: number, id: number, year: number, salt: number, lo: number, hi: number): number {
  return lo + (hi - lo) * unit(seed, id, year, salt)
}

/* How bold (`drive`) and how careful (`caution`) a people is for good, drawn once from the year it was founded. The page asks the same function what the sim drew, so the frame need not carry it (tests/civ-nods.test.ts holds the two together). */
export function traitsOf(seed: number, id: number, born: number): { drive: number; caution: number } {
  const draw = (salt: number): number => CIV.traits[0] + (CIV.traits[1] - CIV.traits[0]) * unit(seed, id, born, salt)
  return { drive: draw(SALT.traits), caution: draw(SALT.traits + 1) }
}

export function expDraw(seed: number, id: number, year: number, salt: number, mean: number): number {
  return -mean * Math.log(unit(seed, id, year, salt))
}

/* The index whose cumulative weight first passes u x total, or -1 when every weight is 0. */
export function pickIndex(weights: readonly number[], u: number): number {
  let total = 0
  for (const w of weights) {
    total += w
  }
  if (total <= 0) {
    return -1
  }
  let acc = 0
  const goal = u * total
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i]
    if (weights[i] > 0 && goal < acc) {
      return i
    }
  }
  for (let i = weights.length - 1; i >= 0; i--) {
    if (weights[i] > 0) {
      return i
    }
  }
  return -1
}
