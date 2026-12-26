import type { Screen } from '../../../../base/screen'
import { ringOf } from '../../../near/rings'
import { LIES } from './panel.constants'

const TAU = Math.PI * 2

/* The ring about her that fills while the key is held; `half` is half her length in the picture. */
export function paintLying(p: Screen, x: number, y: number, half: number, share: number): void {
  if (share <= 0) {
    return
  }
  for (let n = 0; n < LIES.thick; n++) {
    const r = half + LIES.out + n
    ringOf(p, { x, y, rx: r, ry: r }, LIES.ink, LIES.dim)
    ringOf(p, { x, y, rx: r, ry: r, dashes: 1, much: share, turned: -TAU / 4 }, LIES.ink, LIES.lit)
  }
}
