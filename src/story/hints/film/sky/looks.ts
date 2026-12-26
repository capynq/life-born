import { paintFan, paintRead } from '../../../scan/paintScan'
import { BLUE } from '../film.constants'
import type { Stage } from '../stage'

/* The light of the scanner lies on it, and lines run over it. */
export function looks(k: Stage, from: { x: number; y: number }, to: { x: number; y: number; r: number }, on: number): void {
  if (on < 0.02) {
    return
  }
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  paintFan(k.s, { x: from.x, y: from.y, a: Math.atan2(dy, dx), long: Math.hypot(dx, dy), half: to.r, on: true }, BLUE, on, k.t)
  paintRead(k.s, { rx: to.r, ry: to.r, c: BLUE } as Parameters<typeof paintRead>[1], to.x, to.y, k.held * 3, on)
}
