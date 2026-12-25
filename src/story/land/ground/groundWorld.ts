import type { RigPrep } from '../../../render/closeBodyRig'
import { PortraitSurface } from '../../../render/surfaceSlot'
import { BIOME } from '../../../surface/biomes'
import { NEUTRAL_LOOK, type PlanetLook } from '../../../surface/look'
import { TERRAIN } from '../../../surface/terrain'
import type { Climate, Surface } from '../../../surface/types'

export interface GroundWorld {
  surface: Surface
  climate: Climate
  /* How far its own life has come: 0 dead, 6 and up green land. */
  rung: number
}

const DECKS = new Set(['gas-giant', 'ice-giant', 'sub-neptune', 'hot-jupiter', 'greenhouse'])

/* She can come down on whatever has ground; a giant and a world under a deck of cloud have none one sees. */
export const canLand = (prep: RigPrep): boolean => prep.moon !== undefined || !DECKS.has(prep.cls)

/* A moon bears no life, and a world nothing is known of is dead. */
export const rungOf = ({ look, moon }: Pick<RigPrep, 'look' | 'moon'>): number => (moon === undefined ? (look?.life ?? 0) : 0)

/* The world's map and weather made as its globe makes them, so the ground one walks is the ground one saw. */
export function groundWorldOf({ planet, cls, starSeed, seedIndex, tempK, look = NEUTRAL_LOOK, moon }: RigPrep, season: number): GroundWorld {
  const slot = new PortraitSurface()
  const own: PlanetLook = look
  if (moon === undefined) {
    slot.select(planet, cls, starSeed, seedIndex, tempK, season, undefined, own)
  } else {
    slot.selectMoon(moon.moon, planet, moon.parentCls, moon.parentSeed, moon.index, tempK, season, own)
  }
  const { current, climateMap } = slot
  if (current === null || climateMap === null) {
    throw new Error('a world to land on has no surface')
  }
  return { surface: current, climate: climateMap, rung: rungOf({ look, moon }) }
}

/* Where nothing burns up on its way down. */
export const isAirless = (s: Surface): boolean => !s.atmosphere && s.cls !== 'desert'

export const isMolten = (s: Surface, cell: number): boolean => s.terrain[cell] === TERRAIN.lava

/* Water one can step into: a sea under ice is ground. */
export function isOpenWater({ surface, climate }: Pick<GroundWorld, 'surface' | 'climate'>, cell: number): boolean {
  const t = surface.terrain[cell]
  return (t === TERRAIN.deepWater || t === TERRAIN.shallowWater) && climate.biome[cell] !== BIOME.seaIce && climate.biome[cell] !== BIOME.iceSheet
}

/* What stops a foot: water, or molten rock. */
export const isPool = (world: Pick<GroundWorld, 'surface' | 'climate'>, cell: number): boolean => isOpenWater(world, cell) || isMolten(world.surface, cell)
