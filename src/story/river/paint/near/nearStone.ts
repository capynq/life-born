import { hash, type RGB } from '../../../base/math'
import type { NearScreen } from '../../../land/near/nearScreen'
import { DARK, ICE_EDGE, ICE_INK, STONE_INK } from '../paint.constants'

const HOLLOWS = 7
const RIM = 0.08
/* How wide a crack is, and how close they lie. */
const CRACK = { line: 0.05, by: 2.2 } as const

/* The stone from near: hollows and cracks that turn with it as it rolls, lit from where the sun stands on it; one of ice is clear in its depth. */
export function nearStone(p: NearScreen, x: number, y: number, r: number, turn: number, ice: boolean): void {
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const inks = ice ? ICE_INK : STONE_INK
  const holes = Array.from({ length: HOLLOWS }, (_, k) => ({ u: (hash(k, 421) - 0.5) * 1.6, w: (hash(k, 422) - 0.5) * 1.6, r: 0.1 + 0.16 * hash(k, 423) }))
  p.oval(x + 1, y + r - 1, r + 2, 3.6, 0.6, DARK, 0.35)
  p.spread(x - r - 1, y - r - 1, x + r + 1, y + r + 1, 1, (X, Y, grain): RGB | null => {
    const i = X - x
    const j = Y - y
    const a = Math.atan2(j, i)
    const d = Math.hypot(i, j) / (r * (0.95 + 0.06 * Math.sin(a * 5 + turn * 2) + 0.02 * Math.sin(a * 9 - turn * 9)))
    if (d >= 1) {
      return null
    }
    if (d > 1 - RIM && i + j > r * 0.2) {
      return ice ? ICE_EDGE : DARK
    }
    const u = (i * cos + j * sin) / r
    const w = (j * cos - i * sin) / r
    const crack = Math.abs(Math.sin(u * CRACK.by + 1.1 * Math.sin(w * 2.6 + 0.8)))
    if (crack < CRACK.line * (1.2 - d)) {
      return ice ? ICE_INK[3] : STONE_INK[0]
    }
    let light = 0.66 - (i + j * 1.5) / (r * 3) - d * d * 0.12
    for (const k of holes) {
      const at = Math.hypot(u - k.u, w - k.w) / k.r
      light += at < 1 ? -0.2 * (1 - at * at) : at < 1.3 ? 0.08 : 0
    }
    return inks[Math.max(0, Math.min(3, Math.floor((light + (grain - 0.5) * 0.16) * 4)))]
  })
}
