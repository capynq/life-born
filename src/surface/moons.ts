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

export function moonKind(moon: MoonSpec, parentCls: PlanetClass, seed: number): MoonKind {
  if (parentCls === 'gas-giant' && moon.xm < VOLCANIC_XM && unitFrom(seed, 0x91) < VOLCANIC_CHANCE) {
    return 'volcanic'
  }
  if (parentCls === 'gas-giant' || parentCls === 'ice-giant' || parentCls === 'frozen') {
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

export function moonSurface(moon: MoonSpec, parentCls: PlanetClass, seed: number): Surface {
  const kind = moonKind(moon, parentCls, seed)
  const salted = seed ^ MOON_SALT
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
