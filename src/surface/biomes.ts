import { C } from '../render/palette'
import { TERRAIN, TERRAIN_COUNT, TERRAIN_NIGHT, TERRAIN_RAMP } from './terrain'

export const BIOME = {
  ocean: 0,
  seaIce: 1,
  lake: 2,
  iceSheet: 3,
  tundra: 4,
  taiga: 5,
  temperateForest: 6,
  grassland: 7,
  shrubland: 8,
  hotDesert: 9,
  savanna: 10,
  rainforest: 11,
  wetland: 12,
  alpine: 13,
  beach: 14,
  saltFlat: 15,
  bareRock: 16,
} as const

export type BiomeCode = (typeof BIOME)[keyof typeof BIOME]

export const BIOME_COUNT = 17
export const BIOME_SHADE_BASE = TERRAIN_COUNT
export const RIVER_SHADE = TERRAIN_COUNT + BIOME_COUNT
export const SHADE_COUNT = RIVER_SHADE + 1

type Ramp = readonly [number, number, number, number]

const WATER_RAMP: Ramp = [C.oceanMid, C.ocean, C.oceanShallow, C.cyan]

const BIOME_RAMP: readonly Ramp[] = [
  WATER_RAMP,
  [C.glacier, C.ice, C.snow, C.white],
  WATER_RAMP,
  [C.glacier, C.glacier, C.ice, C.snow],
  [C.taiga, C.tundra, C.tundra, C.rock],
  [C.taiga, C.taiga, C.forest, C.tundra],
  [C.jungle, C.jungle, C.forest, C.forest],
  [C.grass, C.grass, C.sulfur, C.sulfur],
  [C.ochre, C.ochre, C.toxic, C.sulfur],
  [C.ochre, C.desert, C.desert, C.sand],
  [C.ochre, C.toxic, C.sulfur, C.sand],
  [C.jungle, C.jungle, C.forest, C.grass],
  [C.taiga, C.jungle, C.forest, C.teal],
  [C.darkRock, C.darkRock, C.rock, C.snow],
  [C.ochre, C.sand, C.sand, C.sand],
  [C.desert, C.sand, C.sand, C.sand],
  [C.darkRock, C.rock, C.steel, C.haze],
]

export const CELL_RAMP_FLAT: Uint8Array = (() => {
  const out = new Uint8Array(SHADE_COUNT * 4)
  for (let shade = 0; shade < SHADE_COUNT; shade++) {
    const ramp =
      shade < TERRAIN_COUNT
        ? TERRAIN_RAMP[shade]
        : shade < RIVER_SHADE
          ? BIOME_RAMP[shade - BIOME_SHADE_BASE]
          : WATER_RAMP
    for (let k = 0; k < 4; k++) {
      out[shade * 4 + k] = ramp[k]
    }
  }
  return out
})()

export const CELL_NIGHT: Uint8Array = (() => {
  const out = new Uint8Array(SHADE_COUNT).fill(C.deep)
  for (let shade = 0; shade < TERRAIN_COUNT; shade++) {
    out[shade] = TERRAIN_NIGHT[shade]
  }
  out[TERRAIN.lava] = TERRAIN_NIGHT[TERRAIN.lava]
  return out
})()

export function biomeShade(biome: number): number {
  return BIOME_SHADE_BASE + biome
}
