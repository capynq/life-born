import { clamp, TAU } from '../../base/math'
import { BERTH, GRAINS, SIGNS } from '../map.constants'

/* Something that stands on the picture, in cells from the star one asks about. */
export interface Spot {
  x: number
  y: number
}

const sideOf = (k: number): number => (k / BERTH.sides) * TAU

function freeAt(spots: readonly Spot[], a: number): number {
  const x = Math.cos(a) * BERTH.gap
  const y = Math.sin(a) * BERTH.gap
  let free: number = BERTH.enough
  for (const p of spots) {
    free = Math.min(free, Math.hypot(p.x - x, p.y - y))
  }
  return free
}

/* On which side of her sun the ship lies quietest: the one farthest from any star. She stays on the side she has unless another is much better. */
export function berthOf(spots: readonly Spot[], was: number | null): number {
  let best = was ?? BERTH.first
  let most = freeAt(spots, best) + BERTH.stays
  for (let k = 0; k < BERTH.sides; k++) {
    const free = freeAt(spots, sideOf(k))
    if (free > most) {
      most = free
      best = sideOf(k)
    }
  }
  return best
}

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const

/* Where so many signs stand beside a star: where they hide the fewest others. */
export function roomFor(spots: readonly Spot[], many: number): Spot {
  const wide = many * SIGNS.apart
  let best: Spot = { x: 0, y: 0 }
  let least = Infinity
  for (const [i, j] of SIDES) {
    const x = i * (SIGNS.gap + wide / 2)
    const y = j * (i === 0 ? SIGNS.gap + SIGNS.size / 2 : SIGNS.size)
    const hides = spots.filter((p) => Math.abs(p.x - x) < wide / 2 + SIGNS.clear && Math.abs(p.y - y) < SIGNS.size / 2 + SIGNS.clear).length
    if (hides < least) {
      least = hides
      best = { x, y }
    }
  }
  return best
}

/* How wide the round of a star's worlds stands among them. */
export const ringOf = (spots: readonly Spot[]): number => clamp(nextOf(spots) - GRAINS.clear, GRAINS.least, GRAINS.r)

/* How far off the nearest of them stands. */
export const nextOf = (spots: readonly Spot[]): number => spots.reduce((least, { x, y }) => Math.min(least, Math.hypot(x, y)), Infinity)
