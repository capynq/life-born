import { TAU } from '../base/math'
import type { Screen } from '../base/screen'
import { FILLS } from './touch.constants'

const DOTS = Math.ceil(TAU * FILLS.r)

/* It fills from the top as the hand stays; `f`: how much of it is full, null for calm eyes. */
export function paintTouch(s: Screen, x: number, y: number, f: number | null): void {
  const { r, dim, full, calm, c } = FILLS
  for (let k = 0; k < DOTS; k++) {
    const a = (k / DOTS) * TAU - TAU / 4
    s.add(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), ...c, f === null ? calm : k < f * DOTS ? full : dim)
  }
}
