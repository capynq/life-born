import { hash } from '../base/math'
import { seenAt } from '../hands/bench'
import type { Works } from '../hands/works'
import type { Cell } from '../land/here'
import type { Look, Sight } from '../scan/pick'
import { AGE_INK, RARE, WORDS } from '../scan/scan.constants'
import { PRINT } from './yonder.constants'

const RARES = Object.keys(RARE) as (keyof typeof RARE)[]

/* What grows on the small islands of a ground. */
export const rareOf = (spot: number): keyof typeof RARE => RARES[Math.floor(hash(spot, 404) * RARES.length)]

/* Of all prints only the one he looks at most: his own, or an old one; they are the same boot. */
function printSight(works: Works, l: Look): Sight[] {
  const { here, tracks, pilot } = works.bench
  const at = l.aim ?? { x: l.x + Math.cos(l.dir) * PRINT.near * 2, y: l.y + Math.sin(l.dir) * PRINT.near * 2 }
  const old = here.ground?.yonder?.prints ?? []
  let best = Infinity
  let out: Sight[] = []
  const look = (k: Cell, id: string): void => {
    const y = seenAt(here, k)
    const d = Math.hypot(k.col - at.x, y - at.y)
    if (d < best && Math.hypot(k.col - pilot.col, k.row - pilot.row) > PRINT.near && here.wet(k.col, k.row) === 0) {
      best = d
      out = [{ id, x: k.col, y, rx: PRINT.r, ry: PRINT.r * 0.7, model: 'print', seed: 0, c: AGE_INK, word: WORDS.print, wide: true }]
    }
  }
  tracks.steps.forEach((k) => look(k, 'print'))
  old.forEach((k) => look(k, 'print-old'))
  return out
}

/* What the glass finds of the prints, and of the rare stones. */
export function yonderSights(works: Works, l: Look): Sight[] {
  const { here } = works.bench
  const word = rareOf(here.ground?.spot ?? 0)
  const gems = (here.ground?.isles ?? []).flatMap((k, n): Sight[] => (k.gem ? [{ id: `gem${n}`, x: k.col, y: seenAt(here, k) - 5, rx: 8, ry: 8, model: 'stone', seed: n, c: RARE[word], word }] : []))
  return [...gems, ...printSight(works, l)]
}
