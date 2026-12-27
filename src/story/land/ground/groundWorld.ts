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

const DECKS = new Set(['gas-giant', 'ice-giant', 'sub-neptune', 'hot-jupiter'])

/* She can come down on whatever has ground; a giant has none. */
export const canLand = (prep: RigPrep): boolean => prep.moon !== undefined || !DECKS.has(prep.cls)

/* A world too hot under its deck of cloud: it is pictured by the deck, and its ground is seen only from below it. */
export const isClouded = ({ cls, moon }: Pick<RigPrep, 'cls' | 'moon'>): boolean => moon === undefined && cls === 'greenhouse'

/* A moon bears no life, and a world nothing is known of is dead. */
export const rungOf = ({ look, moon }: Pick<RigPrep, 'look' | 'moon'>): number => (moon === undefined ? (look?.life ?? 0) : 0)

/* What a world is like now: with another kind it has other grounds than before. */
export const kindOf = (prep: Pick<RigPrep, 'look' | 'moon' | 'cls'>): string => `${prep.cls}/${rungOf(prep)}`

const isSea = (terrain: number): boolean => terrain === TERRAIN.deepWater || terrain === TERRAIN.shallowWater

/* Under the deck no water lies open: where it was are the dry basins. */
const boiled = ({ surface, climate, rung }: GroundWorld): GroundWorld => ({
  surface: { ...surface, terrain: surface.terrain.map((t) => (isSea(t) ? TERRAIN.basin : t)) },
  climate: { ...climate, biome: climate.biome.map((b, cell) => (isSea(surface.terrain[cell]) ? BIOME.hotDesert : b)), river: new Uint8Array(climate.river.length) },
  rung,
})

/* The world's map and weather made as its globe makes them, so the ground one walks is the ground one saw. */
export function groundWorldOf({ planet, cls, starSeed, seedIndex, tempK, look = NEUTRAL_LOOK, moon }: RigPrep, season: number): GroundWorld {
  const slot = new PortraitSurface()
  const own: PlanetLook = look
  if (moon === undefined) {
    /* Under the deck lies the dry hot land it has become. */
    slot.select(planet, cls === 'greenhouse' ? 'desert' : cls, starSeed, seedIndex, tempK, season, undefined, own)
  } else {
    slot.selectMoon(moon.moon, planet, moon.parentCls, moon.parentSeed, moon.index, tempK, season, own)
  }
  const { current, climateMap } = slot
  if (current === null || climateMap === null) {
    throw new Error('a world to land on has no surface')
  }
  const world = { surface: current, climate: climateMap, rung: rungOf({ look, moon }) }
  return isClouded({ cls, moon }) ? boiled(world) : world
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
