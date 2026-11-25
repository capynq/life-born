import { civDraw } from '../../engine/civClock'

const SCALE = 1 / 4294967296

/* Keyed draws for the civ model: every draw is a hash of (seed, civ or sysId, year, salt), so it never depends on how keys or steps were grouped. A uniform in (0, 1), never 0. */
export function unit(seed: number, id: number, year: number, salt: number): number {
  return (civDraw(seed, id, year, salt) + 0.5) * SCALE
}

export function between(seed: number, id: number, year: number, salt: number, lo: number, hi: number): number {
  return lo + (hi - lo) * unit(seed, id, year, salt)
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
