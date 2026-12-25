import { hex, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { OUTLINE } from '../../land/pilot/pilot.constants'

const BODY = ['...a...', '.wwwww.', 'wwkkkww', 'wskkksw', '.sssss.', '..r.r..'] as const
const INKS: Readonly<Record<string, RGB>> = { a: hex('#e8743a'), w: hex('#e6e9f2'), s: hex('#8d97b8'), k: hex('#16283a'), r: hex('#e8743a') }
const WARM = hex('#ffd880')

/* The small one: a shell with one lamp in it. `dim` how much of the far light it gets, `lamp` how it burns. */
export function paintSmall(s: Screen, x: number, y: number, dim: number, lamp: number): void {
  const X = Math.round(x) - 3
  const Y = Math.round(y) - 3
  const at = (i: number, j: number): string => BODY[j]?.[i] ?? '.'
  for (let j = -1; j <= BODY.length; j++) {
    for (let i = -1; i <= 7; i++) {
      const c = at(i, j)
      if (c !== '.') {
        const q = INKS[c]
        s.set(X + i, Y + j, q[0] * dim, q[1] * dim, q[2] * dim)
      } else if (at(i - 1, j) !== '.' || at(i + 1, j) !== '.' || at(i, j - 1) !== '.' || at(i, j + 1) !== '.') {
        s.ink(X + i, Y + j, OUTLINE, 0.62)
      }
    }
  }
  if (lamp > 0) {
    s.ink(X + 3, Y + 2, WARM, lamp)
    s.ink(X + 3, Y + 3, WARM, lamp)
    s.glow(X + 3, Y + 2, 6 + 7 * lamp, WARM, 0.55 * lamp, 4)
  }
}
