import { M } from '../../../render/closer/mats.constants'
import { hash } from '../../base/math'
import { PUFF } from '../../land/view/puff'
import { BANK, EARTHS, ROCKS, SANDS, SNOWS } from '../river.constants'

const PEBBLES = [M.cobble, M.ballast, M.stoneDark] as const

/* The unevenness of a bank at a cell, 0 to 1. */
export const raggedAt = (o: number, w: number): number => PUFF[(((o / w) * 4) & 255) * 256 + (((o % w) * 3) & 255)]

/* Wet earth with nothing on it, and grey pebbles that were washed out of it. */
export function bareOf(o: number, w: number, d: number): number {
  const stone = o - (o % 2) - (Math.floor(o / w) % 2) * w
  const n = raggedAt(stone, w)
  return hash(stone, 11) < BANK.pebbles * n * n * (1.2 - d / BANK.bare) ? PEBBLES[Math.floor(hash(stone, 12) * PEBBLES.length)] : M.mud
}

/* Where the ground falls so steeply toward the viewer a flower would be drawn down the slope as a streak: none grows there. */
export const isSteep = (floor: ArrayLike<number>, w: number, o: number): boolean => floor[o] - floor[o + w] > 1

export const isLand = (m: number): boolean => EARTHS.has(m) || SANDS.has(m) || SNOWS.has(m) || ROCKS.has(m)

/* What wet makes of the ground `d` cells beside it: snow goes, earth and sand grow dark, and pebbles are washed bare where nothing will grow. */
export function dampOf(m: number, o: number, w: number, d: number, bears: boolean): number {
  if (ROCKS.has(m)) {
    return m
  }
  const n = raggedAt(o, w)
  if (SNOWS.has(m) && d > BANK.melts * (0.45 + n + hash(o, 9) * BANK.frays)) {
    return M.snowDark
  }
  return SANDS.has(m) && d > 2 ? M.wetSand : bears ? M.mud : bareOf(o, w, d)
}

/* And what grows of it after that, on a world that bears life: reeds at the water, grass, moss on the stones. */
export function greenOf(m: number, o: number, w: number, d: number): number {
  const n = raggedAt(o, w)
  if (SNOWS.has(m)) {
    return m
  }
  if (ROCKS.has(m)) {
    return n > 0.5 ? M.moss : m
  }
  return d < 2.5 && n > 0.6 ? M.reed : n > 0.62 ? M.grassA : n > 0.36 ? M.grassB : M.moss
}
