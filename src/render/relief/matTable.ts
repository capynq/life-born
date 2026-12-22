import { BIOME, BIOME_SHADE_BASE, LIFE_SHADE } from '../../surface/biomes'
import { TERRAIN } from '../../surface/terrain'
import { DECK_TONES, type DeckKind } from './deck.constants'
import type { GroundKind } from './groundBake'
import { FEATURE, FEATURE_MASK, WATER_DEEP, WATER_SHELF } from './groundGrid'
import { DECK_ROW, MAT, MAT_OF_SHADE } from './materials.constants'

/* Which material a texel shows, by the shade the map gives it and what the ground has there. The map leads: a feature only shows on the plain ground of its kind of world, so a fresh scar on a world with a ground of its own, life, rivers and a people's marks stay what they are. */
const PLAIN_ROCK = [TERRAIN.regolith, TERRAIN.ejecta, TERRAIN.scar, TERRAIN.highland, TERRAIN.mountain, TERRAIN.crust, TERRAIN.ice, TERRAIN.snow, TERRAIN.basin, BIOME_SHADE_BASE + BIOME.bareRock]
const PLAIN_LAVA = [TERRAIN.lava, TERRAIN.crust, TERRAIN.mountain, TERRAIN.sulphur, TERRAIN.highland]
const FROZEN_WATER = [BIOME_SHADE_BASE + BIOME.seaIce, BIOME_SHADE_BASE + BIOME.iceSheet, TERRAIN.ice, TERRAIN.snow]
const OPEN_SEA = [TERRAIN.deepWater, TERRAIN.shallowWater, BIOME_SHADE_BASE + BIOME.ocean]
const DRY = [TERRAIN.dune, TERRAIN.basin, TERRAIN.highland, TERRAIN.mountain, TERRAIN.beach, BIOME_SHADE_BASE + BIOME.hotDesert, BIOME_SHADE_BASE + BIOME.bareRock, BIOME_SHADE_BASE + BIOME.alpine, BIOME_SHADE_BASE + BIOME.saltFlat, BIOME_SHADE_BASE + BIOME.beach]
const SPARSE = [BIOME_SHADE_BASE + BIOME.shrubland, BIOME_SHADE_BASE + BIOME.tundra, TERRAIN.tundra, TERRAIN.lowland]
const BIOME_LAND = [
  ...DRY,
  ...SPARSE,
  ...[BIOME.taiga, BIOME.temperateForest, BIOME.grassland, BIOME.savanna, BIOME.rainforest].map((b) => BIOME_SHADE_BASE + b),
]

type Rule = readonly [codes: readonly number[], feature: number, material: number]

const SHELL_ICE = [...FROZEN_WATER, LIFE_SHADE.iceTint]

/* The kinds of table: one per ground, and the ice shell whose sea has come alive, where every crack is lit from below. */
export type TableKind = Exclude<GroundKind, DeckKind> | 'shellAlive' | 'deck'

const RULES: Record<Exclude<TableKind, 'deck'>, readonly Rule[]> = {
  rock: [
    [PLAIN_ROCK, FEATURE.none, MAT.regolith],
    [PLAIN_ROCK, FEATURE.mare, MAT.mare],
    [PLAIN_ROCK, FEATURE.ray, MAT.ray],
    [PLAIN_ROCK, FEATURE.cap, MAT.snow],
  ],
  lava: [
    [[TERRAIN.lava, TERRAIN.crust, TERRAIN.mountain, TERRAIN.highland], FEATURE.none, MAT.basalt],
    [PLAIN_LAVA, FEATURE.melt, MAT.melt],
    [PLAIN_LAVA, FEATURE.bright, MAT.bright],
  ],
  frozen: [
    [[...FROZEN_WATER, TERRAIN.regolith, TERRAIN.ejecta, TERRAIN.scar, TERRAIN.highland, TERRAIN.mountain], FEATURE.none, MAT.snow],
    [[...FROZEN_WATER, LIFE_SHADE.iceTint, LIFE_SHADE.iceVein, TERRAIN.highland, TERRAIN.mountain, TERRAIN.tundra, BIOME_SHADE_BASE + BIOME.tundra], FEATURE.crevasse, MAT.crevasse],
    [[...FROZEN_WATER, TERRAIN.regolith, TERRAIN.ejecta, TERRAIN.scar], FEATURE.ray, MAT.ray],
    [[LIFE_SHADE.iceGlow], FEATURE.crevasse, MAT.glowIce],
    [FROZEN_WATER, FEATURE.crag, MAT.rock],
  ],
  shell: [
    [FROZEN_WATER, FEATURE.none, MAT.shell],
    [SHELL_ICE, FEATURE.linea, MAT.linea],
    [SHELL_ICE, FEATURE.stain, MAT.stain],
    [SHELL_ICE, FEATURE.seam, MAT.seam],
    [SHELL_ICE, FEATURE.chaos, MAT.stain],
    [[LIFE_SHADE.iceVein, LIFE_SHADE.iceGlow], FEATURE.linea, MAT.glowIce],
    [[LIFE_SHADE.iceVein, LIFE_SHADE.iceGlow], FEATURE.stain, MAT.glowIce],
  ],
  shellAlive: [
    [FROZEN_WATER, FEATURE.none, MAT.shell],
    [SHELL_ICE, FEATURE.linea, MAT.crevasse],
    [SHELL_ICE, FEATURE.stain, MAT.crevasse],
    [SHELL_ICE, FEATURE.seam, MAT.liveIce],
    [SHELL_ICE, FEATURE.chaos, MAT.crevasse],
    [[LIFE_SHADE.iceVein, LIFE_SHADE.iceGlow], FEATURE.linea, MAT.glowIce],
    [[LIFE_SHADE.iceVein, LIFE_SHADE.iceGlow], FEATURE.stain, MAT.glowIce],
  ],
  desert: [
    [[TERRAIN.highland, TERRAIN.mountain], FEATURE.none, MAT.sand],
    [DRY, FEATURE.mesa, MAT.redRock],
    [DRY, FEATURE.salt, MAT.salt],
    [[...DRY, ...SPARSE], FEATURE.scarp, MAT.scarp],
    [[...DRY, ...SPARSE], FEATURE.canyon, MAT.canyon],
    [[...DRY, ...SPARSE], FEATURE.cap, MAT.snow],
  ],
  land: [
    [BIOME_LAND, FEATURE.peak, MAT.rock],
    [BIOME_LAND, FEATURE.crag, MAT.rock],
    [BIOME_LAND, FEATURE.highCrag, MAT.snow],
  ],
}

export const TABLE_SHIFT = 8

function build(rules: readonly Rule[]): Uint8Array {
  const out = new Uint8Array(256 << TABLE_SHIFT)
  for (let code = 0; code < 256; code++) {
    out.fill(MAT_OF_SHADE[code], code << TABLE_SHIFT, (code + 1) << TABLE_SHIFT)
  }
  for (const [codes, feature, material] of rules) {
    for (const code of codes) {
      for (let water = 0; water <= FEATURE_MASK * 4; water += FEATURE_MASK + 1) {
        out[(code << TABLE_SHIFT) | water | feature] = material
      }
    }
  }
  for (const code of OPEN_SEA) {
    for (let feature = 0; feature <= FEATURE_MASK; feature++) {
      out[(code << TABLE_SHIFT) | WATER_DEEP | feature] = MAT.deep
      out[(code << TABLE_SHIFT) | WATER_SHELF | feature] = MAT.shelf
    }
  }
  return out
}

/* A cloud deck shows its tones whatever the map's cells say; only a fresh scar shows, as the darkest of them. */
function deckTable(): Uint8Array {
  const out = new Uint8Array(256 << TABLE_SHIFT)
  for (let i = 0; i < out.length; i++) {
    out[i] = DECK_ROW + (i >> TABLE_SHIFT === TERRAIN.scar ? DECK_TONES - 1 : Math.min(DECK_TONES - 1, i & 255))
  }
  return out
}

const tables = new Map<TableKind, Uint8Array>()

export function matTable(kind: TableKind): Uint8Array {
  let hit = tables.get(kind)
  if (hit === undefined) {
    hit = kind === 'deck' ? deckTable() : build(RULES[kind])
    tables.set(kind, hit)
  }
  return hit
}

