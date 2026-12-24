import { BIOME, type BiomeCode } from '../../surface/biomes'
import { LAKE_EPS, usualClimateSlices } from '../../surface/climate'
import { isWater } from '../../surface/lifePaint'
import { isCloudWorld } from '../../surface/morphPlan'
import type { Slices } from '../../surface/slices'
import { TERRAIN } from '../../surface/terrain'
import type { Climate, Surface } from '../../surface/types'
import { FROZEN_OVER_K, PLAN, WIDE_RIVER } from './colonies.constants'

/* What a colony is laid out by: what its world is for good. Its terrain, its climate in the mean of a year, whether its seas have frozen over and whether it keeps one face to its star; never the season, the weather, its life or what a people has painted on it. */
export interface ColonyGround {
  surface: Surface
  /* Null for a world with neither rain nor rivers. */
  usual: Climate | null
  frozen: boolean
  locked: boolean
}

const HOT = new Set<number>([TERRAIN.lava])
const COLD = new Set<BiomeCode>([BIOME.iceSheet, BIOME.tundra, BIOME.alpine])
const SANDY = new Set<BiomeCode>([BIOME.hotDesert, BIOME.saltFlat, BIOME.beach])
const ICY = new Set<string>(['frozen', 'icy-ocean'])
const RAINLESS = new Set<string>(['barren', 'lava'])

const kindOf = ({ kind, cls }: Surface): string => kind ?? cls

const means = new WeakMap<Float32Array, number>()

/* The warmth of the whole globe: what a season takes from one half it gives to the other. */
function meanOf(temp: Float32Array): number {
  let mean = means.get(temp)
  if (mean === undefined) {
    mean = temp.reduce((sum, t) => sum + t, 0) / temp.length
    means.set(temp, mean)
  }
  return mean
}

export interface ColonyWorld {
  surface: Surface
  frozen: boolean
}

/* The world a colony stands on; part way through a change, the side that holds most of the picture. Null under a deck of cloud, which hides whatever is built below it. */
export function worldUnder(surface: Surface, climate: Climate | undefined): ColonyWorld | null {
  const most = climate?.mix?.most
  if (most !== undefined) {
    return worldUnder(most.surface, most.climate)
  }
  return isCloudWorld(surface) ? null : { surface, frozen: climate !== undefined && meanOf(climate.temp) < FROZEN_OVER_K }
}

export function* groundSlices({ surface, frozen }: ColonyWorld, locked: boolean): Slices<ColonyGround> {
  const kind = kindOf(surface)
  const usual = RAINLESS.has(kind) || ICY.has(kind) ? null : yield* usualClimateSlices(surface)
  return { surface, usual, frozen, locked }
}

export const isWet = ({ surface }: ColonyGround, cell: number): boolean => isWater(surface.terrain[cell])

/* Dry by the lie of the land alone. */
export const isDry = ({ terrain }: Surface, cell: number): boolean => !isWater(terrain[cell]) && !HOT.has(terrain[cell])

/* Ground that carries a building: dry, and in no hollow that a wetter season could fill. */
export function carries({ surface, usual }: ColonyGround, cell: number): boolean {
  return isDry(surface, cell) && (usual === null || (usual.filled[cell] - surface.height[cell] <= LAKE_EPS && usual.river[cell] < WIDE_RIVER))
}

export function planFor(g: ColonyGround, cell: number): number {
  const { surface, usual, frozen } = g
  const kind = kindOf(surface)
  if (isWet(g, cell)) {
    return PLAN.raft
  }
  if (kind === 'desert') {
    return PLAN.desert
  }
  const biome = usual === null ? undefined : (usual.biome[cell] as BiomeCode)
  if (ICY.has(kind) || (!RAINLESS.has(kind) && (frozen || (biome !== undefined && COLD.has(biome))))) {
    return PLAN.ice
  }
  if (RAINLESS.has(kind) || !surface.atmosphere || surface.craters !== undefined) {
    return PLAN.rock
  }
  return biome !== undefined && SANDY.has(biome) ? PLAN.desert : PLAN.garden
}
