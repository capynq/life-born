import { TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Here } from '../../land/here'
import { DUE } from '../hands.constants'
import type { Hands } from '../hands'
import { dueSeam } from './meant'
import { FLAME, WARM } from '../things/inks.constants'

/* While he is by her with free hands every part that waits for its weld glows softly, the one the sign tells of brighter, and the one under the pointer as the flame would light it. */
export function paintDue(p: Screen, h: Hands, here: Here): void {
  const { spots, held, grip, torch, t } = h
  if (!spots.by || held.item !== null) {
    return
  }
  const told = dueSeam(h)
  for (const seam of spots.seams) {
    if (seam.left === 0 || seam === torch.flame?.seam) {
      continue
    }
    const at = spots.at(seam.part)
    const on = grip.now?.does === 'weld' && grip.now.x === at.x && grip.now.y === at.y
    const breath = 0.5 + 0.5 * Math.sin((t / DUE.breathS) * TAU)
    p.glow(here.x(at.x), here.flat(at.y), DUE.r, on ? FLAME : WARM, on ? DUE.on : (DUE.dim + (DUE.lit - DUE.dim) * breath) * (seam === told ? 1 : DUE.others), 5)
  }
}
