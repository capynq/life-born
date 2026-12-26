import type { Screen } from '../base/screen'
import { paintCut } from '../land/near/fineCut'
import { NearScreen } from '../land/near/nearScreen'
import { COPPER, DARK, LIGHT } from './glove.constants'

/* A glove of copper lying on its back, a lamp in its palm and the fingers half open. */
const ROWS = ['...ca.ca.ca....', '...aa.aa.aa....', '...aa.aa.aa.ca.', '...aaaaaaaa.aa.', '..caallllaaaab.', '..aalllllaabb..', '..aaallllaab...', '...aaaaaaab....', '...bbbbbbbb....', '..caaaaaaaab...', '..bbbbbbbbbb...'] as const

/* `shine` 0 to 1 is how clearly it asks to be looked at. */
export function paintLyingGlove(p: Screen, X: number, Y: number, t: number, shine: number): void {
  const at = (i: number, j: number): string => ROWS[j]?.[i] ?? '.'
  const breath = 0.5 + 0.5 * Math.sin(t * 2.1)
  p.glow(X, Y - 3, 20, LIGHT, 0.24 + 0.16 * shine * breath, 5)
  if (p instanceof NearScreen && p.fine > 1) {
    paintCut(p, 'glove', { rows: ROWS, inks: COPPER, grain: 0.14, ragged: 0.2 }, X - 7, Y - 9)
    p.glow(X - 1, Y - 4, 7, LIGHT, 0.35 + 0.3 * breath, 4)
    return
  }
  for (let j = -1; j <= ROWS.length; j++) {
    for (let i = -1; i <= ROWS[0].length; i++) {
      const c = at(i, j)
      if (c !== '.') {
        p.ink(X - 7 + i, Y - 9 + j, COPPER[c])
      } else if (at(i - 1, j) !== '.' || at(i + 1, j) !== '.' || at(i, j - 1) !== '.' || at(i, j + 1) !== '.') {
        p.ink(X - 7 + i, Y - 9 + j, DARK, 0.7)
      }
    }
  }
  p.glow(X - 1, Y - 4, 7, LIGHT, 0.35 + 0.3 * breath, 4)
}
