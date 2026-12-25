import { hash, smooth, TAU } from '../base/math'
import type { Screen } from '../base/screen'
import { GATHER, GATHER_INK } from './jump.constants'

/* Grains of light come in to her from all about, more and faster the fuller she is; in her they are one warm glow. */
export function paintGather(s: Screen, x: number, y: number, share: number, t: number, calm: boolean): void {
  if (share <= 0) {
    return
  }
  s.glow(x, y, GATHER.glow * (0.5 + 1.1 * share), GATHER_INK, 0.55 * share, 6)
  const many = GATHER.grains * smooth(0, 0.8, share)
  for (let k = 0; k < many && !calm; k++) {
    const f = (hash(k, 91) + t * GATHER.pace * (0.6 + 0.6 * hash(k, 92))) % 1
    const r = GATHER.reach * (0.45 + 0.55 * hash(k, 93)) * (1 - f) ** 1.6
    const a = hash(k, 94) * TAU + (1 - f) * TAU * GATHER.turns
    s.add(x + Math.cos(a) * r, y + Math.sin(a) * r, ...GATHER_INK, 0.75 * smooth(0, 0.25, f) * smooth(0, 0.5, share))
  }
}
