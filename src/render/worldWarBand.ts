import { NONE } from '../systems/world/config'
import type { War } from '../systems/world/types'
import type { WorldMap } from './worldMap'
import { siteOf } from './worldSite'
import { warPlace } from './worldWar'
import { BAND_ANGLE } from './worldWar.constants'

/* Where on the globe a war is fought (LB-133), read once per map: the edge of the region it is fought over (warPlace) that faces the enemy, a narrow band of both sides' land along that edge for the red stripes, and the cell in the middle of the edge for the battle mark. A region fought over across the sea has no such edge: its own site stands in for it. A past map keeps no wars, only its front regions: its band runs along the borders between them. */
export interface WarBand {
  /* Per land cell: 1 in the band. */
  cells: Uint8Array
  any: boolean
}

const bands = new WeakMap<WorldMap, WarBand>()
const COS_BAND = Math.cos(BAND_ANGLE)

/* Per cell its unit vector (x, y, z), one table per grid size. */
let grid: { cols: number; rows: number; at: Float32Array } | null = null

function vectors(cols: number, rows: number): Float32Array {
  if (grid === null || grid.cols !== cols || grid.rows !== rows) {
    const at = new Float32Array(cols * rows * 3)
    for (let c = 0; c < cols * rows; c++) {
      const lon = (((c % cols) + 0.5) / cols) * Math.PI * 2
      const lat = Math.PI / 2 - ((Math.floor(c / cols) + 0.5) / rows) * Math.PI
      at[c * 3] = Math.cos(lat) * Math.cos(lon)
      at[c * 3 + 1] = Math.cos(lat) * Math.sin(lon)
      at[c * 3 + 2] = Math.sin(lat)
    }
    grid = { cols, rows, at }
  }
  return grid.at
}

/* Whether a cell touches one that `enemy` accepts (owner, region). */
function touches(map: WorldMap, cell: number, enemy: (owner: number, region: number) => boolean): boolean {
  const { cols, rows, cellRegion } = map.land
  const col = cell % cols
  const row = (cell - col) / cols
  const next = [row * cols + ((col + 1) % cols), row * cols + ((col + cols - 1) % cols), row > 0 ? cell - cols : -1, row < rows - 1 ? cell + cols : -1]
  return next.some((n) => n >= 0 && map.ownerCell[n] !== NONE && enemy(map.ownerCell[n], cellRegion[n]))
}

/* The cells of a region on its border with the enemy, else its site alone. */
export function warEdge(map: WorldMap, region: number, enemy: number): number[] {
  const out: number[] = []
  const cellRegion = map.land.cellRegion
  for (let c = 0; c < cellRegion.length; c++) {
    if (cellRegion[c] === region && map.ownerCell[c] !== NONE && touches(map, c, (owner) => owner === enemy)) {
      out.push(c)
    }
  }
  const site = out.length > 0 ? -1 : siteOf(map.land, region)
  return site >= 0 ? [site] : out
}

/* The side a war's region is fought against: the one of the two that does not hold it. */
function enemyAt(map: WorldMap, war: Pick<War, 'a' | 'b'>, region: number): number {
  return map.owner[region] === war.a ? war.b : war.a
}

/* The cell a war's battle mark stands on: the middle of the fought region's edge with the enemy; -1 for none. */
export function battleCell(map: WorldMap, war: Pick<War, 'a' | 'b'>, region: number): number {
  if (region < 0) {
    return -1
  }
  const at = vectors(map.land.cols, map.land.rows)
  const edge = warEdge(map, region, enemyAt(map, war, region))
  const mean = [0, 0, 0]
  for (const c of edge) {
    for (let k = 0; k < 3; k++) {
      mean[k] += at[c * 3 + k]
    }
  }
  let best = -1
  let bestDot = -Infinity
  for (const c of edge) {
    const dot = at[c * 3] * mean[0] + at[c * 3 + 1] * mean[1] + at[c * 3 + 2] * mean[2]
    if (dot > bestDot) {
      bestDot = dot
      best = c
    }
  }
  return best
}

/* Marks the cells `side` accepts within BAND_ANGLE of the edge. */
function spread(map: WorldMap, edge: readonly number[], side: (owner: number) => boolean, out: Uint8Array): void {
  const at = vectors(map.land.cols, map.land.rows)
  for (let c = 0; c < out.length; c++) {
    if (out[c] === 1 || map.ownerCell[c] === NONE || !side(map.ownerCell[c])) {
      continue
    }
    const x = at[c * 3]
    const y = at[c * 3 + 1]
    const z = at[c * 3 + 2]
    out[c] = edge.some((e) => at[e * 3] * x + at[e * 3 + 1] * y + at[e * 3 + 2] * z >= COS_BAND) ? 1 : 0
  }
}

function pastEdge(map: WorldMap): number[] {
  const out: number[] = []
  const cellRegion = map.land.cellRegion
  for (let c = 0; c < cellRegion.length; c++) {
    const own = map.ownerCell[c]
    if (own !== NONE && map.front[cellRegion[c]] === 1 && touches(map, c, (owner, region) => owner !== own && map.front[region] === 1)) {
      out.push(c)
    }
  }
  return out
}

export function warBand(map: WorldMap): WarBand {
  const kept = bands.get(map)
  if (kept !== undefined) {
    return kept
  }
  const cells = new Uint8Array(map.ownerCell.length)
  for (const war of map.warList) {
    const region = warPlace(map, war)
    if (region >= 0) {
      spread(map, warEdge(map, region, enemyAt(map, war, region)), (owner) => owner === war.a || owner === war.b, cells)
    }
  }
  if (map.warList.length === 0 && map.front.includes(1)) {
    spread(map, pastEdge(map), () => true, cells)
  }
  const band = { cells, any: cells.includes(1) }
  bands.set(map, band)
  return band
}
