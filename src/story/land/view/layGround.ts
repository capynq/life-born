import { MAT_AT, TONES } from '../../../render/closer/light/lut'
import { M } from '../../../render/closer/mats.constants'
import { BAYER } from '../../base/math'
import type { Ground } from '../ground/ground'
import { HEAT } from '../land.constants'
import { isGreen, lift, SURF, surf, type Patch } from './groundView'
import { PUFF } from './puff'

/* Clouds are this seldom on a wet world; a dry one has none. */
const VEIL = 0.66
const GLINT = 1023
const LIT = (1 << MAT_AT) - 1

export const heatOf = (turn: number | null): number => (turn === null ? 0 : Math.max(0, 1 - turn / HEAT.years))

/* A colour as it is when the sun has taken the water out of it. */
function parched(c: number): number {
  const r = Math.min(255, (c & 255) * HEAT.red)
  const g = Math.min(255, ((c >> 8) & 255) * HEAT.green)
  const b = ((c >> 16) & 255) * HEAT.blue
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0
}

/* The bed the water has left, lit as that spot is. */
const bedInk = (table: Uint32Array, tone: number): number => parched(table[(tone >= TONES ? TONES : 0) + ((M.wetSand << MAT_AT) | (tone & LIT))])

/* Lays one row of the ground's picture anew from column `from` up to `to`: the land, its water, the life that spreads over it, and the shadows of the clouds that drift by. */
export function layRow(g: Ground, row: number, from: number, to: number, t: number, life: readonly Patch[]): void {
  /* Whatever lies on it by a pattern or drifts over it keeps to the world, and goes on over its end. */
  const down = row + g.at.row
  const cloudy = !g.dry && !g.molten
  const drift = t * 1.8
  /* Two sheets of cloud, the second finer and aslant. */
  const a = ((down * 0.4 + 40) & 255) << 8
  const b = down * 0.9
  const c = down * 0.3 + drift * 2.2
  const glint = (Math.floor(t * 0.8 + down * 0.37) * 37) & GLINT
  const ry = (down & 3) << 2
  const heat = g.heat ?? 0
  const dried = heat * HEAT.patch
  const ebb = g.ebb ?? 0
  let shade = 0
  for (let col = from; col < to; col++) {
    const over = col + g.at.col
    /* A shadow is read for every other cell; its edge is dithered for each. */
    if (cloudy && ((col & 1) === 0 || col === from)) {
      shade = PUFF[a | ((over * 0.3 - drift) & 255)] * 0.7 + PUFF[(((b + over * 0.35) & 255) << 8) | ((over * 0.8 - c) & 255)] * 0.3
    }
    const o = row * g.w + col
    const under = g.cell[o]
    const table = life.length > 0 && isGreen(life, g.soon[under], col, row) ? g.green : g.bare
    const tone = g.tones[o] + (shade + BAYER[ry | (over & 3)] * 0.06 > VEIL ? TONES : 0)
    const ink = table[tone]
    if (g.wet[under] !== 0 && !g.molten) {
      const d = (g.shore[under] - ebb) * 0.5
      g.ink[o] = d < SURF ? surf(ink, d, over, down, t) : ((over * 7 + down * 131) & GLINT) === glint ? lift(ink, 0.3) : ink
    } else if (!g.molten && g.sea !== undefined && g.sea[under] !== 0) {
      g.ink[o] = bedInk(table, tone)
    } else {
      g.ink[o] = g.soon[under] < dried ? parched(ink) : ink
    }
  }
}
