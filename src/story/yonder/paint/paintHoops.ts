import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { paintCut } from '../../land/near/fineCut'
import { NearScreen } from '../../land/near/nearScreen'

/* Two hoops side by side with the straps for his boots, standing in the last pair of prints. */
const ROWS = ['...ss......ss...', '..sggs....sggs..', '.cOOOOc..cOOOOc.', 'cOO..oCccOO..oCc', 'cO....cccO....cc', 'co....CcCo....Cc', 'co....CcCo....Cc', 'cCo..CCccCo..CCc', '.cCCCCc..cCCCCc.', '..dddd....dddd..'] as const
const INKS: Record<string, RGB> = { s: [70, 58, 74], g: [255, 176, 74], O: [250, 255, 255], o: [190, 236, 242], C: [118, 190, 206], c: [66, 122, 146], d: [34, 62, 84] }
const LINE: RGB = [14, 20, 34]
const GLEAM: RGB = [150, 236, 246]

/* `shine` 0 to 1 is how clearly they ask to be looked at. */
export function paintHoops(p: Screen, X: number, Y: number, t: number, shine: number): void {
  const at = (i: number, j: number): string => ROWS[j]?.[i] ?? '.'
  p.glow(X, Y - 3, 17, GLEAM, 0.2 + 0.1 * shine * (1 + Math.sin(t * 2.1)), 5)
  if (p instanceof NearScreen && p.fine > 1) {
    paintCut(p, 'hoops', { rows: ROWS, inks: INKS, grain: 0.08, ragged: 0.1 }, X - 8, Y - 8)
    return
  }
  for (let j = -1; j <= ROWS.length; j++) {
    for (let i = -1; i <= ROWS[0].length; i++) {
      const c = at(i, j)
      if (c !== '.') {
        p.ink(X - 8 + i, Y - 8 + j, INKS[c])
      } else if (at(i - 1, j) !== '.' || at(i + 1, j) !== '.' || at(i, j - 1) !== '.' || at(i, j + 1) !== '.') {
        p.ink(X - 8 + i, Y - 8 + j, LINE, 0.6)
      }
    }
  }
}
