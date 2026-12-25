import type { Screen } from '../../base/screen'
import type { Here } from '../../land/here'
import type { OldPrint } from '../yonder'
import { TRAIL } from '../yonder.constants'

/* A boot's print, the toes to the right: across, and along. The left heel has a bite in it. */
const SOLE = [[3, -1], [3, 0], [2, -1], [2, 0], [2, 1], [1, -1], [1, 0], [1, 1], [-1, 0], [-1, 1], [-2, 0], [-2, 1], [-1, -1], [-2, -1]] as const
const BITE = 2

/* The cells of a print that goes one way, with how far each is from its middle. */
export function soleOf(left: boolean, way: number): readonly { x: number; y: number }[] {
  const [c, s] = [Math.cos(way), Math.sin(way)]
  const side = left ? -1 : 1
  return SOLE.slice(0, left ? -BITE : undefined).map(([a, b]) => ({ x: a * c - b * side * s, y: (a * s + b * side * c) * TRAIL.low }))
}

/* Prints nobody has blown away in all this time: where no wind goes they stay for ever. */
export function paintPrints(p: Screen, here: Here, prints: readonly OldPrint[]): void {
  for (const { col, row, left, way } of prints) {
    const seen = new Set<number>()
    for (const { x, y } of soleOf(left, way)) {
      const c = Math.round(col + x)
      const r = Math.round(row + y)
      if (seen.has(r * 4096 + c)) {
        continue
      }
      seen.add(r * 4096 + c)
      const X = Math.round(here.x(c))
      const Y = Math.round(here.y(r, c))
      p.ink(X, Y, TRAIL.ink, TRAIL.a)
      p.ink(X, Y + 1, TRAIL.rim, TRAIL.rimA)
    }
  }
}
