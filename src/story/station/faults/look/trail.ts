import { clamp, smooth } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { inHollow, type Plan, type Spot } from '../../plans/plan'
import type { Faults } from '../faults'
import { CELLS, GLOWS, TRAIL } from '../faults.constants'

/* The way from a dead box to a cell: through the middle of each door between them, and to one that lies outside round the edge of the hull. */
export function wayTo({ rooms, doors }: Pick<Plan, 'rooms' | 'doors'>, from: Spot, to: Spot): Spot[] {
  const mids = doors.map(({ x0, y0, x1, y1 }) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }))
  const out = !inHollow({ rooms, doors }, to.x, to.y)
  const end = out ? { x: doors[0].x0 - TRAIL.off, y: to.y - TRAIL.off } : to
  const [a, b] = [Math.min(from.x, end.x), Math.max(from.x, end.x)]
  const between = mids.filter(({ x }) => x > a && x < b).sort((p, q) => (p.x - q.x) * Math.sign(end.x - from.x))
  return [from, ...between, ...(out ? [end] : []), to]
}

/* Faint points go along it, one after another, from what starves to what it wants; for calm eyes they stand. */
export function paintTrail(s: Screen, X: number, Y: number, way: readonly Spot[], a: number, { t, calm }: { t: number; calm: boolean }): void {
  if (a <= 0) {
    return
  }
  const { each, pace, a: most, far } = TRAIL
  let gone = 0
  let next = calm ? each : (t * pace) % each
  for (let k = 0; k + 1 < way.length; k++) {
    const [p, q] = [way[k], way[k + 1]]
    const long = Math.hypot(q.x - p.x, q.y - p.y)
    for (; next < gone + long; next += each) {
      const f = (next - gone) / long
      const [x, y] = [Math.round(X + p.x + (q.x - p.x) * f), Math.round(Y + p.y + (q.y - p.y) * f)]
      const share = a * most * smooth(4, 16, next) * (0.35 + 0.65 * clamp(1 - next / far))
      s.ink(x, y, GLOWS.cell, share)
      s.glow(x, y, 4, GLOWS.cell, share * 0.7, 3)
    }
    gone += long
  }
}

/* The light of a cell that lies out in the open: about it when it is near, and from far off a single point. `g`: how large it all is. */
export function paintBeacon(s: Screen, x: number, y: number, g: number, a: number): void {
  s.glow(x, y, Math.max(CELLS.far, CELLS.r * g), GLOWS.cell, a * CELLS.a, 5)
  if (g < 1) {
    s.ink(Math.round(x), Math.round(y), CELLS.core, a * 0.9)
  }
}

/* Every cell that lies outside, seen from wherever one is. */
export function paintBeacons(s: Screen, X: number, Y: number, f: Faults | null, { g, a }: { g: number; a: number }): void {
  for (const { load, x, y } of f?.cells.lies ?? []) {
    if (load === 'cell' && f !== null && !inHollow(f.laid.plan, x, y)) {
      paintBeacon(s, X + x * g, Y + y * g, g, a)
    }
  }
}
