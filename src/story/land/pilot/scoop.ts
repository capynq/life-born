import { rungOf } from '../ground/groundWorld'
import type { Cell, Here } from '../here'
import type { News } from '../ports'
import { isGreen, type Patch } from '../view/groundView'

/* What the hands would lift out of a place: water, water with life in it, or nothing. */
export function waterAt(here: Here, patches: readonly Patch[], news: News, at: Cell): 'water' | 'green' | null {
  const g = here.ground
  if (g === null || g.molten || here.wet(at.col, at.row) === 0) {
    return null
  }
  const own = news.prep !== null && rungOf(news.prep) >= 1
  return own || isGreen(patches, g.soon[here.at(at.col, at.row)], at.col, at.row) ? 'green' : 'water'
}
