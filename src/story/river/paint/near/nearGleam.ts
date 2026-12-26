import { mix, packed, type RGB } from '../../../base/math'
import type { Here } from '../../../land/here'
import type { NearScreen } from '../../../land/near/nearScreen'
import type { Bend } from '../../run/stream'

interface Gleam {
  /* Where on its way its head is, how far beside the middle, and how long it is, in cells. */
  at: number
  side: number
  long: number
  c: RGB
  a: number
}

/* A line of light on running water, as thin as the sheet allows: thickest in its middle, along the bends of the way. */
export function nearGleam(p: NearScreen, here: Here, way: readonly Bend[], { at, side, long, c, a }: Gleam): void {
  const { fine } = p
  const ink = packed(c[0], c[1], c[2])
  const n = Math.ceil(long * fine)
  for (let q = 0; q < n; q++) {
    const k = at - q / fine
    if (k < 0) {
      return
    }
    const i = Math.floor(k)
    const b = way[i]
    const next = way[Math.min(way.length - 1, i + 1)]
    const col = mix(b.col, next.col, k - i) + side * 0.4
    const row = mix(b.row, next.row, k - i) + side
    if (here.wet(col, row) === 0) {
      continue
    }
    const y = mix(here.y(b.row + side, b.col + side * 0.4), here.y(next.row + side, next.col + side * 0.4), k - i)
    if (here.hides(Math.round(here.x(col)), Math.round(y), row)) {
      continue
    }
    const f = q / n
    const high = 1 + Math.round(Math.sin(f * Math.PI) * fine * 0.35)
    p.block(Math.round(p.across(here.x(col) + 0.5)), Math.round(p.down(y + 0.5) - high / 2), 1, high, ink, Math.min(1, a * 1.2 * Math.sin((1 - f) * Math.PI * 0.8 + 0.3)))
  }
}
