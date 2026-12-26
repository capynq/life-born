import { hash, smooth } from '../../../base/math'
import type { NearScreen } from '../../../land/near/nearScreen'
import { FIRE_INK, ROCK_INK } from '../../danger.constants'

/* Its cracks: how close they lie, how wide the hot line is and the glow beside it; and how many hollows it has. */
const CRACK = { by: 0.21, line: 0.13, glow: 0.34 } as const
const HOLLOWS = 6
const RIM = 0.09

export interface Ball {
  x: number
  y: number
  r: number
}

/* One ball of its flame, `f` of the way back along it: in rags at its rim, and at its end thin. What the `next` one, laid over it, hides anyway is left out. */
export function nearBall(p: NearScreen, { x, y, r }: Ball, next: Ball | null, f: number, t: number): void {
  const qq = r * r
  const thin = 0.8 - 0.62 * f
  /* So far out a ball is whole: its heat is above the third ink's, whatever the grain and the waves take. */
  const whole = next === null ? 0 : next.r * next.r * Math.min(1, 1 - (0.5 + 0.13 + 0.1 - (1 - f) * 0.95) / 0.6)
  p.spread(x - r, y - r, x + r, y + r, 1, (X, Y, grain) => {
    const i = X - x
    const j = Y - y
    const d = (i * i + j * j) / qq
    if (d >= 1 || (next !== null && (X - next.x) ** 2 + (Y - next.y) ** 2 < whole)) {
      return null
    }
    const heat = (1 - d) * 0.6 + (1 - f) * 0.95 + (grain - 0.5) * 0.26 + 0.1 * Math.sin(X * 0.9 + t * 11) * Math.sin(Y * 0.8 - t * 9)
    return heat > 1.2 ? FIRE_INK[0] : heat > 0.86 ? FIRE_INK[1] : heat > 0.5 ? FIRE_INK[2] : grain < thin ? FIRE_INK[3] : null
  })
}

/* The lump: a rough dark stone with hollows, lit by its own fire behind it, with hot cracks that branch over it and turn with it. */
export function nearLump(p: NearScreen, x: number, y: number, r: number, t: number): void {
  const turn = t * 2.6
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const holes = Array.from({ length: HOLLOWS }, (_, k) => ({ u: (hash(k, 401) - 0.5) * 1.5, w: (hash(k, 402) - 0.5) * 1.5, r: 0.12 + 0.14 * hash(k, 403) }))
  const n = r * 1.06
  p.spread(x - n, y - n, x + n, y + n, 1, (X, Y, grain) => {
    const i = X - x
    const j = Y - y
    const d = Math.sqrt(i * i + j * j)
    if (d > n) {
      return null
    }
    const a = Math.atan2(j, i) + turn
    const out = d / (r * (0.88 + 0.08 * Math.sin(a * 3) + 0.05 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 11 + 2)))
    if (out > 1) {
      return null
    }
    if (out > 1 - RIM) {
      return FIRE_INK[out > 1 - RIM * 0.4 ? 1 : 2]
    }
    const u = (i * cos - j * sin) / r
    const w = (i * sin + j * cos) / r
    const by = r * CRACK.by
    const crack = Math.min(Math.abs(Math.sin(u * by * 2.1 + 1.5 * Math.sin(w * by * 1.7 + 0.6))), Math.abs(Math.sin(w * by * 2.3 + 1.3 * Math.sin(u * by * 1.9 + 2))) + 0.04)
    if (crack < CRACK.line * (1 - 0.5 * out)) {
      return FIRE_INK[crack < CRACK.line * 0.4 ? 0 : 1]
    }
    if (crack < CRACK.glow && grain > smooth(CRACK.line, CRACK.glow, crack)) {
      return FIRE_INK[3]
    }
    return stone(u, w, { u: i / r, w: j / r }, grain, holes)
  })
}

/* Its skin between the cracks: `u`, `w` turn with it, `to` stays as it is seen. */
function stone(u: number, w: number, to: { u: number; w: number }, grain: number, holes: readonly { u: number; w: number; r: number }[]): (typeof ROCK_INK)[number] {
  let light = 0.55 - (to.u + to.w) * 0.55
  for (const k of holes) {
    const d = Math.hypot(u - k.u, w - k.w) / k.r
    if (d < 1) {
      light -= 0.4 * (1 - d * d)
    } else if (d < 1.35) {
      light += 0.25
    }
  }
  const tone = light + (grain - 0.5) * 0.35
  return ROCK_INK[tone > 1.05 ? 1 : tone > 0.45 ? 2 : 3]
}
