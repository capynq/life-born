import { hash32 } from '../sim/rng'
import type { MoonSpec, PlanetClass } from '../systems/types'
import { buildTerrestrial, craterField, type Recipe } from './generate'
import { unitFrom } from './seed'
import { TERRAIN } from './terrain'
import { MAP_COLS, MAP_ROWS, type Surface } from './types'

export type MoonKind = 'barren' | 'icy' | 'volcanic'

const VOLCANIC_XM = 0.12
const VOLCANIC_CHANCE = 0.4
const MOON_CRATERS = 40
const MOON_SALT = 0x6d6f6f6e

const BARREN_MOON: Recipe = { mode: 'barren', seaLo: 0, seaHi: 0, relief: 1.1, capLat: Infinity, atmosphere: false }
const ICE_MOON: Recipe = { mode: 'ice', seaLo: 0, seaHi: 0, relief: 0.9, capLat: Infinity, atmosphere: false }
const VOLCANIC_MOON: Recipe = { mode: 'lava', seaLo: 0.02, seaHi: 0.05, relief: 1.1, capLat: Infinity, atmosphere: false }

const CACHE_LIMIT = 32
const cache = new Map<string, Surface>()

/* Each inner moon of a gas giant rolls its own volcanism; the moon's index salts the parent's seed. */
export function moonKind(moon: MoonSpec, parentCls: PlanetClass, seed: number, moonIndex = 0): MoonKind {
  if (parentCls === 'gas-giant' && moon.xm < VOLCANIC_XM && unitFrom(hash32(seed, moonIndex), 0x91) < VOLCANIC_CHANCE) {
    return 'volcanic'
  }
  if (parentCls === 'gas-giant' || parentCls === 'ice-giant' || parentCls === 'sub-neptune' || parentCls === 'frozen' || parentCls === 'icy-ocean') {
    return 'icy'
  }
  return 'barren'
}

function remap(surface: Surface, from: readonly number[], to: number): Surface {
  const terrain = Uint8Array.from(surface.terrain)
  for (let i = 0; i < terrain.length; i++) {
    if (from.includes(terrain[i])) {
      terrain[i] = to
    }
  }
  return { ...surface, terrain }
}

export function moonSurface(moon: MoonSpec, parentCls: PlanetClass, seed: number, moonIndex = 0): Surface {
  const kind = moonKind(moon, parentCls, seed, moonIndex)
  const key = `${seed >>> 0}|${moonIndex}|${kind}`
  const hit = cache.get(key)
  if (hit !== undefined) {
    return hit
  }
  const surface = buildMoon(kind, seed, moonIndex)
  cache.set(key, surface)
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) {
      cache.delete(oldest)
    }
  }
  return surface
}

function buildMoon(kind: MoonKind, seed: number, moonIndex: number): Surface {
  const salted = hash32(seed ^ MOON_SALT, moonIndex)
  if (kind === 'volcanic') {
    const base = buildTerrestrial(VOLCANIC_MOON, 'lava', salted, MAP_COLS, MAP_ROWS)
    return remap(base, [TERRAIN.crust], TERRAIN.sulphur)
  }
  if (kind === 'icy') {
    const base = buildTerrestrial(ICE_MOON, 'frozen', salted, MAP_COLS, MAP_ROWS)
    const icy = remap(base, [TERRAIN.lowland, TERRAIN.highland, TERRAIN.tundra, TERRAIN.crust], TERRAIN.ice)
    return craterField(icy, salted, MOON_CRATERS)
  }
  return craterField(buildTerrestrial(BARREN_MOON, 'barren', salted, MAP_COLS, MAP_ROWS), salted, MOON_CRATERS)
}
