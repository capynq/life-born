import { PATCH_COLS, PATCH_ROWS, type CloserSite } from '../../../render/closer/types'
import { hash32 } from '../../../sim/rng'
import { BIOME } from '../../../surface/biomes'
import { TERRAIN } from '../../../surface/terrain'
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

/* The world's own cells about a place, in the words the game's near ground is made from. */
export function siteAt(world: GroundWorld, cell: number): CloserSite {
  const { surface, climate } = world
  const { cols, rows, terrain } = surface
  const n = PATCH_COLS * PATCH_ROWS
  const site: CloserSite = { key: hash32(surface.seed, cell), water: new Float32Array(n), rough: new Float32Array(n), river: new Uint8Array(n), cold: new Float32Array(n), sand: new Float32Array(n), shallow: new Float32Array(n), biome: new Uint8Array(n), down: new Int16Array(n).fill(-1) }
  const c0 = cell % cols
  const r0 = (cell - c0) / cols
  const index = new Map<number, number>()
  for (let p = 0; p < n; p++) {
    const i = p % PATCH_COLS
    const at = r0 + (p - i) / PATCH_COLS - (PATCH_ROWS >> 1)
    const row = Math.max(0, Math.min(rows - 1, at))
    const c = row * cols + ((((c0 + i - (PATCH_COLS >> 1)) % cols) + cols) % cols)
    if (row === at) {
      index.set(c, p)
    }
    const t = terrain[c]
    const pool = isPool(world, c)
    site.water[p] = pool ? 1 : 0
    site.shallow[p] = t === TERRAIN.shallowWater ? 1 : 0
    site.biome[p] = climate.biome[c]
    site.rough[p] = pool ? 0 : (ROUGH[t] ?? 0.1)
    site.river[p] = row === at && climate.river[c] >= RIVER_FROM ? 1 : 0
    site.cold[p] = coldOf(t, climate.biome[c])
    site.sand[p] = isSandy(t, climate.biome[c]) ? 1 : 0
  }
  for (const [c, p] of index) {
    const next = climate.downstream[c]
    const q = next >= 0 ? index.get(next) : undefined
    if (site.river[p] === 1 && q !== undefined) {
      site.down[p] = q
    }
  }
  return site
}
