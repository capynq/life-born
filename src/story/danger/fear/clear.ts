import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { inHut } from '../../village/homes'
import type { Hut } from '../../village/village'
import { WALLS } from './fear.constants'

/* Where to step from a place in or against a house, by the shortest way through its long side; null where one stands free. */
export function clearOfWalls(huts: readonly Hut[], at: Cell): Cell | null {
  const k = huts.find((h) => inHut(h, at, WALLS.near))
  if (k === undefined) {
    return null
  }
  const x = at.col - k.col
  const y = (at.row - k.row) / FORE
  const long = Math.hypot(x, y) || 1
  const across = y * k.ux - x * k.uy
  const side = across < 0 ? -1 : 1
  const off = k.hd === 0 ? k.hw + WALLS.off - long : k.hd + WALLS.off - Math.abs(across)
  const [nx, ny] = k.hd === 0 ? [x / long, y / long] : [-k.uy * side, k.ux * side]
  return { col: at.col + nx * off, row: at.row + ny * off * FORE }
}
