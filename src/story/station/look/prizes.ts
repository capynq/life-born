import { hex, type RGB } from '../../base/math'
import { CELLS, GLOWS } from '../faults/faults.constants'
import type { Load, Prize } from '../loads/carry.constants'
import { BRASS, FRAME, PAPER, PLATE } from './look.constants'
import type { Plate } from './plate'
import { ball, bar, flat, lumps } from './shapes'

const HEART = [hex('#ff8a3a'), hex('#ffc070'), hex('#fff0c4')] as const
const STEEL = hex('#dfe8f4')
const TIN = [hex('#22526a'), hex('#3a7c98'), hex('#64b0c8')] as const
const LINING = hex('#ffe9b4')
const GEM = [hex('#6a3fb0'), hex('#a470ea'), hex('#dcb8ff'), hex('#fbf2ff')] as const
const ROCK = [hex('#2a2634'), hex('#453e52'), hex('#645a72')] as const

/* What each of them throws on the walls about it and on whoever bears it. */
export const PRIZE_LIGHT: Readonly<Record<Prize, RGB>> = { heart: hex('#ffab5c'), kit: hex('#8fdcff'), rich: hex('#c69aff') }

const isPrize = (load: Load): load is Prize => load in PRIZE_LIGHT

/* The light that goes with one on his cord: how far, how strong, and its colour. */
export const lightOf = (load: Load): { r: number; a: number; c: RGB } | null => (load === 'cell' ? { r: CELLS.r, a: CELLS.a, c: GLOWS.cell } : isPrize(load) ? { r: 30, a: 0.6, c: PRIZE_LIGHT[load] } : null)

/* So much of its own colour a thing has that shines of itself. */
export const BURNS: Partial<Record<string, number>> = { heart: 0.85, kit: 0.7, rich: 0.8, cell: 0.75 }

/* The heart of a dead station, still warm: a glowing ball in a round cage with a handle. */
export function layHeart(p: Plate, x: number, y: number): void {
  ball(p, x, y, 7, (i, j) => HEART[Math.hypot(i - x, j - y) < 2.6 ? 2 : Math.hypot(i - x, j - y) < 4.6 ? 1 : 0])
  for (let k = -7; k <= 7; k++) {
    const out = Math.sqrt(64 - k * k)
    for (const [w, c] of [[-1, 2], [-0.42, 1], [0.42, 1], [1, 2]] as const) {
      p.put(x + w * out, y + k, FRAME[c], w * 0.8, 0, 0.6)
    }
  }
  for (const j of [-8, 8]) {
    flat(p, { x0: x - 6, y0: y + j - 1, x1: x + 7, y1: y + j + 1 }, () => BRASS[3])
  }
  for (const [i, j] of [[-3, -10], [-3, -11], [-2, -12], [-1, -12], [0, -12], [1, -12], [2, -12], [3, -11], [3, -10]]) {
    p.put(x + i, y + j, BRASS[2])
  }
}

/* A box of all that mends a ship, open: its lid stands up behind, and out of its lit inside look the tools. */
export function layKit(p: Plate, x: number, y: number): void {
  flat(p, { x0: x - 10, y0: y - 9, x1: x + 10, y1: y - 1 }, (i, j) => (j === y - 9 || Math.abs(i - x + 0.5) > 9 ? TIN[2] : TIN[0]))
  flat(p, { x0: x - 8, y0: y - 3, x1: x + 8, y1: y }, () => LINING)
  /* A spanner, a roll of tape, a plate and a drill. */
  bar(p, x - 6, y - 1, x - 7, y - 8, 2, STEEL)
  for (const [i, j] of [[-9, -10], [-9, -11], [-6, -10], [-6, -11], [-8, -9], [-7, -9]]) {
    p.put(x + i, y + j, STEEL)
  }
  ball(p, x - 1, y - 4, 3.4, (i, j) => (Math.hypot(i - x + 1, j - y + 4) < 1.5 ? TIN[0] : BRASS[3]))
  flat(p, { x0: x + 3, y0: y - 8, x1: x + 6, y1: y }, (_, j) => (j === y - 7 ? FRAME[0] : PLATE[3]))
  bar(p, x + 7, y - 1, x + 8, y - 11, 1, PAPER)
  flat(p, { x0: x - 10, y0: y, x1: x + 10, y1: y + 8 }, (i, j) => (j === y ? TIN[2] : Math.abs(i - x + 0.5) > 8 ? TIN[2] : Math.abs(i - x + 0.5) < 2 && j < y + 4 ? BRASS[3] : TIN[1]))
}

interface Gem { x: number; lean: number; high: number; wide: number }
const GEMS: readonly Gem[] = [{ x: -7, lean: -5, high: 8, wide: 4 }, { x: 7, lean: 5, high: 9, wide: 4 }, { x: -3, lean: -2, high: 14, wide: 5 }, { x: 4, lean: 2, high: 11, wide: 5 }, { x: 1, lean: 0, high: 17, wide: 6 }]

/* A stone broken open: out of its dark shell stand crystals with light in them. */
export function layRich(p: Plate, x: number, y: number): void {
  const foot = y + 4
  for (const { x: i, lean, high, wide } of GEMS) {
    for (let k = 0; k <= high; k += 0.5) {
      const half = (wide / 2) * Math.min(1, (high - k) / 3.5)
      const mid = x + i + (lean * k) / high
      for (let e = -half; e <= half; e += 0.5) {
        const edge = Math.abs(e) < 0.6 && k > 2
        p.put(mid + e, foot - k, GEM[edge ? 3 : e < 0 ? 2 : k < 4 ? 0 : 1], e < 0 ? -0.6 : 0.6, -0.2, 0.7)
      }
    }
  }
  ball(p, x, foot + 1, 10, (i, j) => {
    const lip = foot - 1 + Math.round(2 * lumps(i, 3, 4, 91))
    return j < lip || j > foot + 6 ? null : ROCK[j < lip + 1 ? 2 : lumps(i, j, 3, 92) > 0.55 ? 1 : 0]
  })
}
