import { SHORE_REACH } from './ground.constants'
import { isPool, type GroundWorld } from './groundWorld'

/* Cells of the map a landing far from water is worth. */
const NO_SHORE = 16
const SHORE_BEHIND = 0.8

/* Where she comes down when that cell of the map is pointed at: on it, or on the nearest dry ground that has a shore. */
export function landingCell(world: Pick<GroundWorld, 'surface' | 'climate'>, cell: number): number {
  const { cols, rows } = world.surface
  const col = cell % cols
  const row = Math.min(rows - 3, Math.max(2, (cell - col) / cols))
  const at = (c: number, r: number): number => r * cols + (((c % cols) + cols) % cols)
  const pool = (c: number, r: number): boolean => isPool(world, at(c, r))
  let best = Infinity
  let out = -1
  for (let reach = SHORE_REACH; out < 0 && reach < cols; reach *= 2) {
    for (let r = Math.max(2, row - reach); r <= Math.min(rows - 3, row + reach); r++) {
      for (let i = -reach; i <= reach; i++) {
        const c = col + i
        if (pool(c, r)) {
          continue
        }
        const before = pool(c + 1, r) || pool(c, r + 1)
        const d = Math.hypot(i, r - row) + (before ? 0 : pool(c - 1, r) ? SHORE_BEHIND : NO_SHORE)
        if (d < best) {
          best = d
          out = at(c, r)
        }
      }
    }
  }
  return out < 0 ? at(col, row) : out
}
