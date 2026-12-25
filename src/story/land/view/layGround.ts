import { TONES } from '../../../render/closer/light/lut'
import { BAYER } from '../../base/math'
import type { Ground } from '../ground/ground'
import { isGreen, lift, SURF, surf, type Patch } from './groundView'
import { PUFF } from './puff'

/* Clouds are this seldom on a wet world; a dry one has none. */
const VEIL = 0.66
const GLINT = 1023

/* Lays one row of the ground's picture anew from column `from` up to `to`: the land, its water, the life that spreads over it, and the shadows of the clouds that drift by. */
export function layRow(g: Ground, row: number, from: number, to: number, t: number, life: readonly Patch[]): void {
  const cloudy = !g.dry && !g.molten
  const drift = t * 1.8
  /* Two sheets of cloud, the second finer and aslant. */
  const a = ((row * 0.4 + 40) & 255) << 8
  const b = row * 0.9
  const c = row * 0.3 + drift * 2.2
  const glint = (Math.floor(t * 0.8 + row * 0.37) * 37) & GLINT
  const ry = (row & 3) << 2
  let shade = 0
  for (let col = from; col < to; col++) {
    /* A shadow is read for every other cell; its edge is dithered for each. */
    if (cloudy && ((col & 1) === 0 || col === from)) {
      shade = PUFF[a | ((col * 0.3 - drift) & 255)] * 0.7 + PUFF[(((b + col * 0.35) & 255) << 8) | ((col * 0.8 - c) & 255)] * 0.3
    }
    const o = row * g.w + col
    const under = g.cell[o]
    const table = life.length > 0 && isGreen(life, g.soon[under], col, row) ? g.green : g.bare
    const ink = table[g.tones[o] + (shade + BAYER[ry | (col & 3)] * 0.06 > VEIL ? TONES : 0)]
    if (g.wet[under] === 0 || g.molten) {
      g.ink[o] = ink
    } else {
      const d = g.shore[under] * 0.5
      g.ink[o] = d < SURF ? surf(ink, d, col, row, t) : ((col * 7 + row * 131) & GLINT) === glint ? lift(ink, 0.3) : ink
    }
  }
}
