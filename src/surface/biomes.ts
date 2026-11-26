import { CIV_HUES, lineInk, shadeInk, tintInk } from '../render/civInk'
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
export const LIFE_SHADE_BASE = RIVER_SHADE + 1

/* The shades a world's life paints over its map (LB-117): a mat on the shore, a bloom in the water, a reef on the shelf, and a glow in the ice of a shell world. Only the life paint writes them. */
export const LIFE_SHADE = {
  shoreLand: LIFE_SHADE_BASE,
  shoreWater: LIFE_SHADE_BASE + 1,
  bloomThin: LIFE_SHADE_BASE + 2,
  bloom: LIFE_SHADE_BASE + 3,
  bloomDense: LIFE_SHADE_BASE + 4,
  reef: LIFE_SHADE_BASE + 5,
  iceTint: LIFE_SHADE_BASE + 6,
  iceVein: LIFE_SHADE_BASE + 7,
  iceGlow: LIFE_SHADE_BASE + 8,
} as const

export const LIFE_SHADE_COUNT = 9
export const CIV_SHADE_BASE = LIFE_SHADE_BASE + LIFE_SHADE_COUNT

/* The shades a civilisation paints over its home world (LB-9 C6): per civ hue four kinds, from settled land (a day tint) through dim, plain and bright lights, then two shared kinds for scars and ruins. Only the civ paint writes them. */
export const CIV_KIND = { land: 0, dim: 1, light: 2, bright: 3 } as const
const CIV_KINDS = 4
export const CIV_SHADE_SCORCH = CIV_SHADE_BASE + CIV_HUES * CIV_KINDS
export const CIV_SHADE_RUIN = CIV_SHADE_SCORCH + 1
export const CIV_SHADE_COUNT = CIV_HUES * CIV_KINDS + 2
export const SHADE_COUNT = CIV_SHADE_BASE + CIV_SHADE_COUNT

export function civShadeOf(hue: number, kind: number): number {
  return CIV_SHADE_BASE + hue * CIV_KINDS + kind
}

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

const LIFE_RAMP: readonly Ramp[] = [
  [C.taiga, C.tundra, C.tundra, C.tundra],
  [C.oceanMid, C.tundra, C.tundra, C.tundra],
  [C.ocean, C.oceanShallow, C.cyan, C.cyan],
  [C.oceanShallow, C.cyan, C.cyan, C.ice],
  [C.cyan, C.cyan, C.ice, C.ice],
  [C.jungle, C.tundra, C.toxic, C.toxic],
  [C.glacier, C.glacier, C.glacier, C.glacier],
  [C.teal, C.cyan, C.cyan, C.cyan],
  [C.teal, C.teal, C.cyan, C.cyan],
]

const LIFE_NIGHT: readonly number[] = [C.deep, C.deep, C.deep, C.deep, C.deep, C.deep, C.deep, C.navy, C.teal]

function civRamp(shade: number): Ramp {
  if (shade === CIV_SHADE_SCORCH) {
    return [C.crust, C.crust, C.darkRock, C.darkRock]
  }
  if (shade === CIV_SHADE_RUIN) {
    return [C.darkRock, C.rock, C.rock, C.slate]
  }
  const hue = Math.floor((shade - CIV_SHADE_BASE) / CIV_KINDS)
  switch ((shade - CIV_SHADE_BASE) % CIV_KINDS) {
    case CIV_KIND.land:
      return [tintInk(hue), tintInk(hue), shadeInk(hue), shadeInk(hue)]
    case CIV_KIND.dim:
      return [tintInk(hue), tintInk(hue), tintInk(hue), shadeInk(hue)]
    case CIV_KIND.light:
      return [tintInk(hue), shadeInk(hue), shadeInk(hue), lineInk(hue)]
    default:
      return [shadeInk(hue), shadeInk(hue), lineInk(hue), lineInk(hue)]
  }
}

function civNight(shade: number): number {
  if (shade >= CIV_SHADE_SCORCH) {
    return C.deep
  }
  const hue = Math.floor((shade - CIV_SHADE_BASE) / CIV_KINDS)
  switch ((shade - CIV_SHADE_BASE) % CIV_KINDS) {
    case CIV_KIND.dim:
      return tintInk(hue)
    case CIV_KIND.light:
      return shadeInk(hue)
    case CIV_KIND.bright:
      return lineInk(hue)
    default:
      return C.deep
  }
}

export const CELL_RAMP_FLAT: Uint8Array = (() => {
  const out = new Uint8Array(SHADE_COUNT * 4)
  for (let shade = 0; shade < SHADE_COUNT; shade++) {
    const ramp =
      shade < TERRAIN_COUNT
        ? TERRAIN_RAMP[shade]
        : shade < RIVER_SHADE
          ? BIOME_RAMP[shade - BIOME_SHADE_BASE]
          : shade === RIVER_SHADE
            ? WATER_RAMP
            : shade < CIV_SHADE_BASE
              ? LIFE_RAMP[shade - LIFE_SHADE_BASE]
              : civRamp(shade)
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
  for (let k = 0; k < LIFE_SHADE_COUNT; k++) {
    out[LIFE_SHADE_BASE + k] = LIFE_NIGHT[k]
  }
  for (let shade = CIV_SHADE_BASE; shade < SHADE_COUNT; shade++) {
    out[shade] = civNight(shade)
  }
  return out
})()

export function biomeShade(biome: number): number {
  return BIOME_SHADE_BASE + biome
}
