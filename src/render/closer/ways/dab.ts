import { ERA } from '../../../systems/world/config'
import { boxOf, FORE } from '../land/field'
import { M } from '../mats.constants'
import type { Way } from '../plan/streets'
import { OWNER, USED, type Site } from '../town/stand'

const DECK = 2

/* Lays one round of road: on dry ground its colour only, over water a deck that stands clear of it. */
export function dab(site: Site, x: number, y: number, r: number, mat: number, over: boolean): void {
  const { f, land, used } = site
  const { ox, oy } = f.frame
  const { i0, i1, j0, j1 } = boxOf(f, x, y, r, r)
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      if ((i - ox - x) ** 2 + ((j - oy) / FORE - y) ** 2 > r * r) {
        continue
      }
      const c = j * f.w + i
      if (over || land.isWater(i - ox, (j - oy) / FORE)) {
        f.top[c] = f.ground[c] = f.eave[c] = DECK
        f.matWall[c] = site.town.era >= ERA.kingdoms && !land.shelf ? M.stoneB : M.timberDark
        f.owner[c] = OWNER.pier
      }
      f.matTop[c] = mat
      used[c] = USED.way
    }
  }
}

/* Points of a way that lie in the town, and whether any house needs it there. */
export function wayStands(site: Site, way: Way, k: number): boolean {
  return way.need[k] > 0 && way.need[k] <= site.town.count
}

export const nearTown = (site: Site, x: number, y: number): boolean => Math.hypot(x - site.plan.centre.x, y - site.plan.centre.y) < site.town.reach * 1.12 + 5
