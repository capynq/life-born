import type { Screen } from '../../base/screen'
import { INK } from '../../line/line.constants'
import { OUTREACH } from './pointing.constants'

interface Spot { x: number; y: number }

/* The end of his reach on the way to what the pointer is on: dots that lead out from him, and a bar across the way where they stop. */
export function paintBeyond(s: Screen, from: Spot, end: Spot): void {
  const d = Math.hypot(end.x - from.x, end.y - from.y) || 1
  const [c, n] = [(end.x - from.x) / d, (end.y - from.y) / d]
  for (let k = OUTREACH.from; k < d - OUTREACH.step / 2; k += OUTREACH.step) {
    s.ink(Math.round(from.x + c * k), Math.round(from.y + n * k), INK.own, OUTREACH.dots * (k / d))
  }
  for (const [by, ink, a] of [[1, INK.dark, 0.6], [0, INK.own, OUTREACH.a]] as const) {
    let was: [number, number] | null = null
    for (let k = -OUTREACH.half; k <= OUTREACH.half; k += 0.5) {
      const back = OUTREACH.bow * (k / OUTREACH.half) ** 2
      const at: [number, number] = [Math.round(end.x - c * back - n * k), Math.round(end.y - n * back + c * k) + by]
      if (was === null || at[0] !== was[0] || at[1] !== was[1]) {
        s.ink(at[0], at[1], ink, a)
      }
      was = at
    }
  }
}
