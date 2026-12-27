import { PATCH_COLS, PATCH_ROWS, type CloserSite } from '../../../render/closer/types'
import { hash32 } from '../../../sim/rng'
import { BIOME } from '../../../surface/biomes'
import { TERRAIN } from '../../../surface/terrain'
import { colOf, realCell, rowOf, spotAt } from '../edge/spots'
import { isPool, type GroundWorld } from './groundWorld'

const RIVER_FROM = 2

const ROUGH: Partial<Record<number, number>> = { [TERRAIN.mountain]: 1, [TERRAIN.highland]: 0.7, [TERRAIN.crust]: 0.4, [TERRAIN.scar]: 0.6 }

function coldOf(terrain: number, biome: number): number {
  if (terrain === TERRAIN.snow || terrain === TERRAIN.ice || biome === BIOME.iceSheet || biome === BIOME.seaIce) {
    return 1
  }
  return biome === BIOME.tundra || terrain === TERRAIN.tundra ? 0.6 : 0
}

const isSandy = (terrain: number, biome: number): boolean => terrain === TERRAIN.dune || terrain === TERRAIN.beach || biome === BIOME.hotDesert

/* Whether so much water makes a river one sees. */
export const carries = (river: number): boolean => river >= RIVER_FROM

/* How many cells of the map, over and down; both odd. */
interface Size {
  cols: number
  rows: number
}

const TOWN: Size = { cols: PATCH_COLS, rows: PATCH_ROWS }

/* The spots about one, row by row. */
export function spotsAbout(spot: number, { cols, rows }: Size): Int32Array {
  return Int32Array.from({ length: cols * rows }, (_, p) => spotAt(colOf(spot) + (p % cols) - (cols >> 1), rowOf(spot) + Math.floor(p / cols) - (rows >> 1)))
}

/* The cell of the patch a river flows on to from another, or -1. */
function onTo(cells: Int32Array, cols: number, p: number, next: number): number {
  for (let k = 0; k < 9; k++) {
    const i = (p % cols) + (k % 3) - 1
    const q = p + (Math.floor(k / 3) - 1) * cols + (k % 3) - 1
    if (i >= 0 && i < cols && q >= 0 && q < cells.length && cells[q] === next) {
      return q
    }
  }
  return -1
}

/* The world's own cells about a place, in the words the game's near ground is made from. */
export function siteAt(world: GroundWorld, spot: number, size = TOWN): CloserSite {
  const { surface: { terrain, seed }, climate: { biome, river, downstream } } = world
  const cells = spotsAbout(spot, size).map(realCell)
  const pools = Array.from(cells, (c) => isPool(world, c))
  return {
    key: hash32(seed, spot),
    water: Float32Array.from(pools, (pool) => (pool ? 1 : 0)),
    shallow: Float32Array.from(cells, (c) => (terrain[c] === TERRAIN.shallowWater ? 1 : 0)),
    biome: Uint8Array.from(cells, (c) => biome[c]),
    rough: Float32Array.from(cells, (c, p) => (pools[p] ? 0 : (ROUGH[terrain[c]] ?? 0.1))),
    river: Uint8Array.from(cells, (c) => (carries(river[c]) ? 1 : 0)),
    cold: Float32Array.from(cells, (c) => coldOf(terrain[c], biome[c])),
    sand: Float32Array.from(cells, (c) => (isSandy(terrain[c], biome[c]) ? 1 : 0)),
    down: Int16Array.from(cells, (c, p) => (carries(river[c]) && downstream[c] >= 0 ? onTo(cells, size.cols, p, downstream[c]) : -1)),
  }
}
