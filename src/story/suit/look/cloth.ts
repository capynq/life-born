import { clamp, hash, mix, type RGB } from '../../base/math'
import { CLOTHS } from '../suit.constants'

/* What the cloak looks like at a place, `a` -1 to 1 across and `b` 0 to 1 down: the same for the small drawing, the near one and the one that lies there. */
export interface Cloth {
  readonly patches: readonly number[]
  readonly torn: number
}

/* So many patches lie across it and down it. */
export const GRID = { across: 5, down: 4 } as const

const BARE = [0]

/* Which cloth a patch of it is: the first one it began as, and here and there what others gave. */
export function clothAt({ patches }: Cloth, m: number, n: number): number {
  const all = patches.length === 0 ? BARE : patches
  const own = hash(m * 7 + n * 13, 621)
  return all[own < 0.34 ? 0 : Math.floor(hash(m * 11 + n * 5, 622) * all.length)]
}

/* Its hem is in rags where it is torn, and holes come. */
export function isHole({ torn }: Cloth, a: number, b: number): boolean {
  if (torn <= 0) {
    return false
  }
  const cut = hash(Math.round((a + 1) * 4.5), 623)
  return b > 1 - torn * 0.7 * cut || (torn > 0.5 && hash(Math.round((a + 1) * 4) * 9 + Math.round(b * 7), 624) < (torn - 0.5) * 0.4)
}

/* An ink of it, `light` -1 to 1 about its own. */
export function inkOf(cloth: number, light: number): RGB {
  const c = CLOTHS[cloth % CLOTHS.length]
  const to = light < 0 ? 26 : 255
  const k = clamp(Math.abs(light)) * (light < 0 ? 0.6 : 0.4)
  return [mix(c[0], to, k), mix(c[1], to * (light < 0 ? 0.8 : 0.95), k), mix(c[2], to * (light < 0 ? 1.5 : 0.85), k)]
}
