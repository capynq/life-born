import { bayer, hash } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Cell, Here } from '../../land/here'
import type { NearScreen } from '../../land/near/nearScreen'
import { nearStone } from './near/nearStone'
import { DARK, ICE_EDGE, ICE_INK, STONE_INK } from './paint.constants'

interface Look {
  /* How far it has rolled, how it trembles and how large it is by now. */
  turn: number
  shake: number
  r: number
  ice: boolean
}

export function paintStone(p: Screen, here: Here, at: Cell, look: Look, t: number): void {
  stoneOn(p, here.x(at.col), here.y(at.row, at.col), look, t)
}

/* It lies at x, y of the picture. */
export function stoneOn(p: Screen, x0: number, y0: number, { turn, shake, r: size, ice }: Look, t: number): void {
  const r = Math.max(2, Math.round(size))
  const off = Math.sin(t * 38) * shake
  if (p.fine > 1) {
    nearStone(p as NearScreen, x0 + off * 0.8, y0 - r + 2, Math.max(2, size), turn, ice)
    return
  }
  const inks = ice ? ICE_INK : STONE_INK
  const x = Math.round(x0 + off * 1.6)
  const y = Math.round(y0) - r + 2
  for (let i = -r - 2; i <= r + 2; i++) {
    for (let j = 0; j < 4; j++) {
      if ((i * i) / ((r + 2) ** 2) + (j * j) / 14 < 1) {
        p.ink(x + i + 1, y + r - 2 + j, DARK, 0.35)
      }
    }
  }
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const wide = r * (0.93 + 0.09 * Math.sin(Math.atan2(j, i) * 5 + turn * 2))
      const d = Math.hypot(i, j) / wide
      if (d < 1) {
        const a = Math.atan2(j, i) - turn
        const grain = hash(Math.floor(Math.cos(a) * d * 4) * 13 + Math.floor(Math.sin(a) * d * 4), 6)
        const lit = 0.62 - (i + j * 1.5) / (r * 3.2) + (grain - 0.5) * 0.4 + (bayer(x + i, y + j) - 0.5) * 0.18
        p.ink(x + i, y + j, d > 0.9 && i + j > 2 ? (ice ? ICE_EDGE : DARK) : inks[Math.max(0, Math.min(3, Math.floor(lit * 4)))])
      }
    }
  }
}
