import { CAP, cellAt, stampRound, type Field } from '../../../render/closer/land/field'
import { MID_X, MID_Y } from '../../../render/closer/land/landform'
import { M } from '../../../render/closer/mats.constants'
import { hash32 } from '../../../sim/rng'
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

/* Stones lie in crowds, small ones mostly, on land and at the edge of the water; the place she lands on is free. */
export function layStones(f: Field, land: WideLand, seed: number, taken: Taken, cleft: CleftPlan | null = null): Stone[] {
  const out: Stone[] = []
  let owner = 1
  for (let k = 0; k < STONES.draws; k++) {
    const h = hash32(seed, k + 9)
    const x = ((h & 1023) / 1023) * FRAME.w - FRAME.ox
    const y = ((((h >> 10) & 1023) / 1023) * FRAME.h - FRAME.oy) / FORE
    const off = Math.hypot(x - MID_X, y - MID_Y)
    const c = cellAt(f, x, y)
    const big = ((h >> 20) & 255) / 255
    const r = STONES.small + big ** 3 * STONES.big
    if (c < 0 || off < (r > STONES.wide ? STONES.wideFree : STONES.free) || land.water(x, y) > 0.6 || land.river(x, y) < 0 || land.noise.fbm(x / 60 + 9, y / 60 + 70) < STONES.from || taken(x + FRAME.ox, y * FORE + FRAME.oy, r)) {
      continue
    }
    const at = { col: Math.round(x + FRAME.ox), row: Math.round(y * FORE + FRAME.oy) }
    if (cleft?.free(at, r) === false) {
      continue
    }
    out.push({ ...at, r })
    owner = heap(f, x, y, r, h, f.ground[c], owner)
  }
  return out
}
