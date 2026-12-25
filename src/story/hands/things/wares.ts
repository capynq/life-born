import type { Screen } from '../../base/screen'
import { LINE, WARE_INKS, WARES } from './inks.constants'

/* What the peoples of the ground make: a painted jar with a stopper, and a sheaf with its band. */
export type Ware = keyof typeof WARES

export function paintWare(p: Screen, kind: Ware, X: number, Y: number): void {
  const rows = WARES[kind]
  const wide = rows[0].length
  const at = (i: number, j: number): string => rows[j]?.[i] ?? '.'
  const x0 = X - (wide >> 1)
  const y0 = Y - rows.length + 4
  for (let j = -1; j <= rows.length; j++) {
    for (let i = -1; i <= wide; i++) {
      const c = at(i, j)
      if (c !== '.') {
        p.ink(x0 + i, y0 + j, WARE_INKS[c])
      } else if (at(i - 1, j) !== '.' || at(i + 1, j) !== '.' || at(i, j - 1) !== '.' || at(i, j + 1) !== '.') {
        p.ink(x0 + i, y0 + j, LINE, 0.7)
      }
    }
  }
}
