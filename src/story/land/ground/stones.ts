import { CAP, cellAt, stampRound, type Field } from '../../../render/closer/land/field'
import { M } from '../../../render/closer/mats.constants'
import { hash32 } from '../../../sim/rng'
import { wrap } from '../../base/math'
import { GIRTH } from '../edge/edge.constants'
import type { Cell } from '../here'
import { FORE, FRAME, STONES } from './ground.constants'
import type { Stone } from './ground'
import type { WideLand } from './wideLand'
import type { Taken } from '../../village/lay/layVillages'
import type { CleftPlan } from '../../yonder/ground/cleftPlan'

/* One boulder, or one with two lesser ones at its foot. Gives the next free owner. */
function heap(f: Field, x: number, y: number, r: number, seed: number, floor: number, owner: number): number {
  const parts = r > 2.5 ? 3 : 1
  for (let q = 0; q < parts; q++) {
    const g = hash32(seed, q)
    const a = (g & 255) / 40
    const size = r * (q === 0 ? 1 : 0.55)
    const off = q === 0 ? 0 : r
    stampRound(f, { x: x + Math.cos(a) * off * 0.9, y: y + Math.sin(a) * off * 0.7, r: size, floor: Math.max(0, floor - 1), wall: Math.round(size * 0.2), cap: CAP.dome, rise: size * 0.75, matWall: M.rockC, matTop: (g & 512) !== 0 ? M.rockA : M.rockB, owner: owner + q })
  }
  return owner + parts
}

/* A place a stone may lie at, and its lot. */
interface Draw {
  x: number
  y: number
  h: number
}

/* The places on a ground, one in each square of the world's own net: the same from whichever ground they are seen. */
function drawsOn({ frame: { ox, oy } }: Field, seed: number): Draw[] {
  const { cols, rows } = STONES.round
  const [wide, deep] = [GIRTH.col / cols, GIRTH.row / rows]
  const [left, back] = [Math.floor(-ox / wide), Math.floor(-oy / deep)]
  const across = Math.ceil(FRAME.w / wide) + 1
  return Array.from({ length: across * (Math.ceil(FRAME.h / deep) + 1) }, (_, k) => {
    const i = left + (k % across)
    const j = back + Math.floor(k / across)
    const h = hash32(seed, wrap(j, rows) * cols + wrap(i, cols))
    return { x: (i + (h & 1023) / 1023) * wide, y: ((j + ((h >> 10) & 1023) / 1023) * deep) / FORE, h }
  })
}

/* Stones lie in crowds, small ones mostly, on land and at the edge of the water; the place she came down at is free. */
export function layStones(f: Field, land: WideLand, taken: Taken, landing: Cell | null, cleft: CleftPlan | null = null): Stone[] {
  const out: Stone[] = []
  let owner = 1
  const { ox, oy } = f.frame
  for (const { x, y, h } of drawsOn(f, land.seed)) {
    const c = cellAt(f, x, y)
    const at = { col: Math.round(x + ox), row: Math.round(y * FORE + oy) }
    const off = landing === null ? Infinity : Math.hypot(at.col - landing.col, (at.row - landing.row) / FORE)
    const big = ((h >> 20) & 255) / 255
    const r = STONES.small + big ** 3 * STONES.big
    if (c < 0 || off < (r > STONES.wide ? STONES.wideFree : STONES.free) || land.water(x, y) > 0.6 || land.river(x, y) < 0 || land.noise.fbm(land.grain.x(x, y) / 60 + 9, land.grain.y(x, y) / 60 + 70) < STONES.from || taken(x + ox, y * FORE + oy, r)) {
      continue
    }
    if (cleft?.free(at, r) === false) {
      continue
    }
    out.push({ ...at, r })
    owner = heap(f, x, y, r, h, f.ground[c], owner)
  }
  return out
}
