import { BIOME, BIOME_SHADE_BASE, CIV_SHADE_BASE, CIV_SHADE_RUIN, CIV_SHADE_SCORCH, LIFE_SHADE, RIVER_SHADE, SHADE_COUNT } from '../../surface/biomes'
import { TERRAIN } from '../../surface/terrain'
import { C } from '../palette'
import { DECK_TONES } from './deck.constants'
import { FARM_CODE, YOUNG_FOREST, YOUNG_RAINFOREST, YOUNG_TAIGA } from './landCodes.constants'

/* What the ground of a solid world is made of (LB-134): six palette steps from deep shade to full light, the colour at night, how much of the relief shows, whether it is water, and how far the world's own tint (metals, age, mass, cold) and its heat reach it. */
export interface Material {
  ramp: readonly number[]
  night: number
  relief: number
  water: boolean
  tint: number
  heat: boolean
}

export const RAMP_STEPS = 6
/* One row of colours per material: its six steps, its night, and its night where a second star lights it faintly, so a row is found by a shift. */
export const RAMP_ROW = 8
export const NIGHT_AT = 6
export const FAINT_AT = 7

const list: Material[] = []

function add(ramp: readonly number[], extra: Partial<Material> = {}): number {
  return list.push({ ramp, night: C.deep, relief: 1, water: false, tint: 0, heat: true, ...extra }) - 1
}

const WATER = { night: C.abyss, relief: 0, water: true, heat: false }
const LAMP = { heat: false }

export const MAT = {
  deep: add([C.abyss, C.oceanDeep, C.oceanDeep, C.oceanMid, C.oceanMid, C.ocean], WATER),
  sea: add([C.abyss, C.oceanDeep, C.oceanMid, C.oceanMid, C.ocean, C.ocean], WATER),
  shelf: add([C.oceanDeep, C.oceanMid, C.ocean, C.ocean, C.oceanShallow, C.oceanShallow], WATER),
  bloom: add([C.oceanDeep, C.ocean, C.oceanShallow, C.oceanShallow, C.cyan, C.cyan], WATER),
  bloomDense: add([C.oceanDeep, C.oceanShallow, C.cyan, C.cyan, C.ice, C.ice], WATER),
  bloomFull: add([C.oceanDeep, C.ocean, C.oceanShallow, C.cyan, C.cyan, C.ice], WATER),
  algae: add([C.oceanDeep, C.taiga, C.tundra, C.tundra, C.tundra, C.tundra], WATER),
  coral: add([C.oceanDeep, C.jungle, C.tundra, C.tundra, C.toxic, C.toxic], WATER),
  beach: add([C.darkRock, C.ochre, C.desert, C.sand, C.sand, C.sand], { relief: 0.5, tint: 0.4 }),
  forest: add([C.deep, C.taiga, C.jungle, C.jungle, C.forest, C.grass]),
  rain: add([C.deep, C.taiga, C.taiga, C.jungle, C.jungle, C.forest]),
  taiga: add([C.deep, C.deep, C.taiga, C.taiga, C.jungle, C.tundra]),
  grass: add([C.taiga, C.jungle, C.forest, C.grass, C.grass, C.sulfur]),
  savanna: add([C.taiga, C.toxic, C.toxic, C.sulfur, C.sulfur, C.sand], { tint: 0.4 }),
  shrub: add([C.deep, C.taiga, C.toxic, C.toxic, C.sulfur, C.desert], { tint: 0.6 }),
  sand: add([C.maroon, C.rust, C.ochre, C.desert, C.desert, C.sand], { tint: 1 }),
  redRock: add([C.crust, C.maroon, C.rust, C.ember, C.ember, C.peach], { relief: 1.3, tint: 0.7 }),
  scarp: add([C.crust, C.maroon, C.rust, C.ochre, C.desert, C.peach], { relief: 1.3, tint: 1 }),
  canyon: add([C.void, C.crust, C.crust, C.maroon, C.maroon, C.rust], { night: C.abyss }),
  salt: add([C.darkRock, C.desert, C.sand, C.mist, C.snow, C.white], { relief: 0.4, tint: 0.4 }),
  rock: add([C.navy, C.darkRock, C.darkRock, C.rock, C.rock, C.haze], { relief: 1.3, tint: 0.8 }),
  tundra: add([C.deep, C.taiga, C.darkRock, C.tundra, C.tundra, C.haze], { tint: 0.4 }),
  moss: add([C.deep, C.taiga, C.jungle, C.tundra, C.tundra, C.haze]),
  snow: add([C.navy, C.steel, C.haze, C.glacier, C.snow, C.white], { night: C.navy }),
  seaIce: add([C.navy, C.steel, C.haze, C.glacier, C.snow, C.white], { night: C.navy, relief: 0.6 }),
  liveIce: add([C.navy, C.teal, C.haze, C.glacier, C.glacier, C.ice], { night: C.navy, relief: 0.8 }),
  crevasse: add([C.abyss, C.indigo, C.teal, C.teal, C.cyan, C.ice]),
  shell: add([C.navy, C.steel, C.haze, C.mist, C.snow, C.white], { night: C.navy, relief: 0.8 }),
  linea: add([C.crust, C.maroon, C.maroon, C.rust, C.rust, C.rock], { relief: 0.6 }),
  stain: add([C.navy, C.darkRock, C.darkRock, C.rock, C.rock, C.haze], { night: C.navy, relief: 0.8 }),
  seam: add([C.navy, C.steel, C.steel, C.haze, C.haze, C.mist], { night: C.navy, relief: 0.8 }),
  glowIce: add([C.indigo, C.teal, C.cyan, C.cyan, C.ice, C.ice], { night: C.teal, relief: 0.4 }),
  regolith: add([C.abyss, C.navy, C.darkRock, C.rockyDust, C.rock, C.mist], { relief: 1.2, tint: 1 }),
  mare: add([C.abyss, C.deep, C.navy, C.darkRock, C.darkRock, C.rockyDust], { tint: 1 }),
  ray: add([C.navy, C.darkRock, C.rock, C.haze, C.mist, C.white], { relief: 1.1, tint: 0.5 }),
  basalt: add([C.void, C.crust, C.crust, C.maroon, C.darkRock, C.rock], { night: C.crust, relief: 1.2, heat: false }),
  sulphur: add([C.crust, C.toxic, C.ochre, C.sulfur, C.sand, C.starPale], { heat: false }),
  melt: add([C.starDeepRed, C.starRed, C.lava, C.lava, C.starOrange, C.lavaBright], { night: C.lava, relief: 0.2, ...LAMP }),
  bright: add([C.lava, C.lava, C.lavaBright, C.lavaBright, C.starPale, C.starPale], { night: C.lavaBright, relief: 0, ...LAMP }),
  char: add([C.void, C.abyss, C.crust, C.crust, C.darkRock, C.rock], { night: C.abyss, relief: 1.2, heat: false }),
  ruin: add([C.abyss, C.navy, C.darkRock, C.rock, C.rock, C.haze], { relief: 1.4 }),
  deepWood: add([C.deep, C.deep, C.taiga, C.taiga, C.jungle, C.jungle], { relief: 1.3 }),
} as const

export const MATERIALS: readonly Material[] = list

/* The marks a civilisation paints have no material of their own: they keep the picture's four steps, as rows after the materials. The tones of a cloud deck (deckRamps.ts) come after them. */
export interface KeptRow {
  row: number
  shade: number
  relief: number
}

export const KEPT_ROWS: readonly KeptRow[] = Array.from({ length: CIV_SHADE_SCORCH - CIV_SHADE_BASE }, (_, k) => ({ row: list.length + k, shade: CIV_SHADE_BASE + k, relief: 0.6 }))
export const DECK_ROW = list.length + KEPT_ROWS.length
export const ROW_COUNT = DECK_ROW + DECK_TONES

const DECK_EDGE_PALE = 3
const DECK_EDGE_DARK = 8

/* The material of each shade of a world's map. */
export const MAT_OF_SHADE: Uint8Array = (() => {
  const t = new Uint8Array(256).fill(MAT.rock)
  const biome = (b: number, m: number): void => {
    t[BIOME_SHADE_BASE + b] = m
  }
  t[TERRAIN.deepWater] = MAT.sea
  t[TERRAIN.shallowWater] = MAT.shelf
  t[TERRAIN.beach] = MAT.beach
  t[TERRAIN.lowland] = MAT.grass
  t[TERRAIN.snow] = MAT.snow
  t[TERRAIN.ice] = MAT.snow
  t[TERRAIN.lava] = MAT.melt
  t[TERRAIN.crust] = MAT.basalt
  t[TERRAIN.dune] = MAT.sand
  t[TERRAIN.basin] = MAT.sand
  t[TERRAIN.tundra] = MAT.tundra
  t[TERRAIN.scar] = MAT.char
  t[TERRAIN.regolith] = MAT.regolith
  t[TERRAIN.ejecta] = MAT.ray
  t[TERRAIN.sulphur] = MAT.sulphur
  biome(BIOME.ocean, MAT.sea)
  biome(BIOME.seaIce, MAT.seaIce)
  biome(BIOME.lake, MAT.shelf)
  biome(BIOME.iceSheet, MAT.snow)
  biome(BIOME.tundra, MAT.tundra)
  biome(BIOME.taiga, MAT.taiga)
  biome(BIOME.temperateForest, MAT.forest)
  biome(BIOME.grassland, MAT.grass)
  biome(BIOME.shrubland, MAT.shrub)
  biome(BIOME.hotDesert, MAT.sand)
  biome(BIOME.savanna, MAT.savanna)
  biome(BIOME.rainforest, MAT.rain)
  biome(BIOME.wetland, MAT.rain)
  biome(BIOME.alpine, MAT.rock)
  biome(BIOME.beach, MAT.beach)
  biome(BIOME.saltFlat, MAT.salt)
  biome(BIOME.bareRock, MAT.rock)
  t[RIVER_SHADE] = MAT.shelf
  t[LIFE_SHADE.shoreLand] = MAT.moss
  t[LIFE_SHADE.shoreWater] = MAT.algae
  t[LIFE_SHADE.bloomThin] = MAT.bloom
  t[LIFE_SHADE.bloom] = MAT.bloomFull
  t[LIFE_SHADE.bloomDense] = MAT.bloomDense
  t[LIFE_SHADE.reef] = MAT.coral
  t[LIFE_SHADE.iceTint] = MAT.liveIce
  t[LIFE_SHADE.iceVein] = MAT.crevasse
  t[LIFE_SHADE.iceGlow] = MAT.glowIce
  t[CIV_SHADE_SCORCH] = MAT.char
  t[CIV_SHADE_RUIN] = MAT.ruin
  t[FARM_CODE] = MAT.grass
  t[YOUNG_TAIGA] = MAT.taiga
  t[YOUNG_FOREST] = MAT.forest
  t[YOUNG_RAINFOREST] = MAT.rain
  for (const { row, shade } of KEPT_ROWS) {
    t[shade] = row
  }
  /* Where a closing deck's cells and the ground beside them meet, a pixel may read a deck's shade as ground. */
  t[TERRAIN.deckLight] = DECK_ROW + DECK_EDGE_PALE
  t[TERRAIN.deckDark] = DECK_ROW + DECK_EDGE_DARK
  return t
})()

if (SHADE_COUNT > 256 || ROW_COUNT > 256) {
  throw new Error('a material no longer fits a byte')
}
