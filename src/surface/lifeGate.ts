import { BIOME, biomeShade, type BiomeCode } from './biomes'
import type { Climate, Surface } from './types'

/* How far a world's life shows on its globe (LB-7). A world's rung gates what the page paints: no green land before land life (rung 6), and an oxygen sky only after the Great Oxidation (rung 3). A look with no rung (labs, benches, tests) is ungated. */
export const OXYGEN_RUNG = 3
export const LAND_RUNG = 6

export const GATE_PALE = 0
export const GATE_BARE = 1
export const GATE_FULL = 2
export const GATE_NONE = 3

export function lifeGateOf(life: number | undefined): number {
  if (life === undefined) {
    return GATE_NONE
  }
  return life >= LAND_RUNG ? GATE_FULL : life >= OXYGEN_RUNG ? GATE_BARE : GATE_PALE
}

export const LIFE_CODES = 9

/* A world's life as a small key (0 for a look with no rung, 1 to 8 for rungs 0 to 7), for whatever caches what the life paints. */
export function lifeCodeOf(life: number | undefined): number {
  return life === undefined ? 0 : 1 + Math.min(7, Math.max(0, Math.floor(life)))
}

/* The cell life was brought to, as a small key; 0 for a world's own life, which shows everywhere. */
export const sownCodeOf = (cell: number | undefined): number => (cell === undefined ? 0 : cell + 1)

const GREEN_TO_ROCK: Partial<Record<BiomeCode, BiomeCode>> = {
  [BIOME.tundra]: BIOME.bareRock,
  [BIOME.taiga]: BIOME.bareRock,
  [BIOME.temperateForest]: BIOME.bareRock,
  [BIOME.grassland]: BIOME.bareRock,
  [BIOME.rainforest]: BIOME.bareRock,
  [BIOME.wetland]: BIOME.bareRock,
  [BIOME.shrubland]: BIOME.hotDesert,
  [BIOME.savanna]: BIOME.hotDesert,
}

export const isGreenBiome = (biome: number): boolean => biome in GREEN_TO_ROCK

const WATER_SKY = new Set(['temperate', 'ocean', 'super-earth'])

const gated = new WeakMap<Climate, Map<number, Climate>>()

/* The climate as its world's life lets it show: vegetated land turns to bare rock or sand below land life, and a wet world's sky stays pale below oxygen air. The arrays the gate leaves alone are shared with the base climate, and the result is cached per base climate and gate. */
export function gateClimate(base: Climate, surface: Surface, gate: number): Climate {
  if (gate >= GATE_FULL) {
    return base
  }
  let mine = gated.get(base)
  if (mine === undefined) {
    mine = new Map()
    gated.set(base, mine)
  }
  let hit = mine.get(gate)
  if (hit === undefined) {
    hit = build(base, surface, gate)
    mine.set(gate, hit)
  }
  return hit
}

function build(base: Climate, surface: Surface, gate: number): Climate {
  const pale = gate === GATE_PALE && surface.atmosphere && WATER_SKY.has(surface.cls)
  const n = base.biome.length
  let biome: Uint8Array | null = null
  let shade: Uint8Array | null = null
  for (let i = 0; i < n; i++) {
    const to = GREEN_TO_ROCK[base.biome[i] as BiomeCode]
    if (to === undefined) {
      continue
    }
    if (biome === null || shade === null) {
      biome = Uint8Array.from(base.biome)
      shade = Uint8Array.from(base.shade)
    }
    biome[i] = to
    shade[i] = biomeShade(to)
  }
  if (biome === null && !pale) {
    return base
  }
  return { ...base, biome: biome ?? base.biome, shade: shade ?? base.shade, ...(pale ? { paleSky: true } : {}) }
}
