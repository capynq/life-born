import { seenAt } from '../../hands/bench'
import type { Here } from '../../land/here'
import type { Look, Sight } from '../../scan/pick'
import { WATER, WORDS } from '../../scan/scan.constants'
import { PLUG, SCENT } from '../river.constants'

const drop = { model: 'drop', c: WATER, word: WORDS.water, use: 'air', seed: 0 } as const

/* What the glass finds of a lake that is still held back: the stone at its mouth, and what seeps from it, there where he looks. */
export function damSights(here: Here, l: Look): Sight[] {
  const lake = here.ground?.lake
  if (lake === undefined || here.wet(lake.mouth.col, lake.mouth.row) > 0) {
    return []
  }
  const at = l.aim ?? { x: l.x + Math.cos(l.dir) * SCENT.ahead, y: l.y + Math.sin(l.dir) * SCENT.ahead }
  const { mouth, trail } = lake
  const out: Sight[] = [{ ...drop, id: 'dam', x: mouth.col, y: seenAt(here, mouth) - PLUG.r / 2, rx: SCENT.stone, ry: SCENT.stone }]
  let best = Infinity
  for (let k = 0; k < trail.length; k += 2) {
    const [col, row] = [trail[k], trail[k + 1]]
    const y = seenAt(here, { col, row })
    const d = Math.hypot(col - at.x, y - at.y)
    if (d < best) {
      best = d
      out[1] = { ...drop, id: 'seep', x: col, y, rx: SCENT.seep, ry: SCENT.seep }
    }
  }
  return out
}
