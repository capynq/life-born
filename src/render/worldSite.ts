import type { Land } from '../systems/world/land'

/* A cell of region r to stand a town on: its site, else (a region the land can no longer be lived on has no site, and the ruins of its towns still stand there) the middle one of its cells; -1 when it has none. */
export function siteOf(land: Land, r: number): number {
  if (land.site[r] >= 0) {
    return land.site[r]
  }
  const cells: number[] = []
  for (let c = 0; c < land.cellRegion.length; c++) {
    if (land.cellRegion[c] === r) {
      cells.push(c)
    }
  }
  return cells.length === 0 ? -1 : cells[cells.length >> 1]
}
