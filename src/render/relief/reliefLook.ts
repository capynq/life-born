import { isCloudWorld, type MorphSide } from '../../surface/morphPlan'
import type { Climate, Surface } from '../../surface/types'
import { LIFE_SHADE } from '../../surface/biomes'
import { C } from '../palette'
import { groundKindOf, type GroundKind } from './groundBake'
import { matTable, type TableKind } from './matTable'
import { reliefRamps } from './reliefRamps'

/* The air of a world as the page draws it: its colours on the day and night limb and on a limb no star lights, how strongly it whitens the ground near the limb, and the calmer limb of a globe a few pixels wide, where a whole ring of the full colours would outweigh the ground. */
export interface Air {
  day: number
  night: number
  dim: number
  haze: number
  tiny: { day: number; night: number } | null
}

/* One ground a picture shows: the surface it is baked from (null for a cloud deck), the materials and colours it is painted with, how hard its slopes are lit and how bright its light is. */
export interface ReliefSide {
  surface: Surface | null
  table: Uint8Array
  ramps: Uint8Array
  strength: number
  gain: number
}

/* What a solid world's picture is drawn from: its grounds, which of them each cell shows (null with one), and its air. */
export interface ReliefLook {
  sides: readonly ReliefSide[]
  pick: Uint8Array | null
  air: Air | null
}

const STRENGTH: Record<GroundKind, number> = { rock: 0.95, lava: 0.7, frozen: 0.52, shell: 0.52, desert: 0.52, land: 0.52 }
const DUST_AIR: Air = { day: C.peach, night: C.maroon, dim: C.rust, haze: 1.1, tiny: { day: C.ochre, night: C.navy } }
const PALE_AIR: Air = { day: C.steel, night: C.navy, dim: C.steel, haze: 1.6, tiny: null }
const BLUE_AIR: Air = { day: C.cyan, night: C.indigo, dim: C.cyan, haze: 2.2, tiny: null }
const ROCK_GAIN = 0.83

/* A desert has thin, dusty air though the surface model gives it none; rock, lava and ice shells are bare. */
function airOf(surface: Surface, climate: Climate | undefined): Air | null {
  if (climate?.airless === true || surface.craters !== undefined || isCloudWorld(surface)) {
    return null
  }
  switch (groundKindOf(surface)) {
    case 'desert':
      return DUST_AIR
    case 'frozen':
    case 'land':
      return !surface.atmosphere ? null : climate?.paleSky === true ? PALE_AIR : BLUE_AIR
    default:
      return null
  }
}

/* Life under an ice shell shows once it glows through the ice. */
function tableKind(kind: GroundKind | null, climate: Climate | undefined): TableKind | null {
  return kind === 'shell' && climate?.shade.includes(LIFE_SHADE.iceGlow) === true ? 'shellAlive' : kind
}

function sideOf(surface: Surface, climate: Climate | undefined): ReliefSide {
  const kind = isCloudWorld(surface) ? null : groundKindOf(surface)
  return { surface: kind === null ? null : surface, table: matTable(tableKind(kind, climate)), ramps: reliefRamps(climate), strength: kind === null ? 0 : STRENGTH[kind], gain: kind === 'rock' ? ROCK_GAIN : 1 }
}

/* A change part way through may itself start from one that was: every end it is mixed from is one side here. */
function gather(side: MorphSide, sides: ReliefSide[]): Uint8Array {
  const n = side.surface.cols * side.surface.rows
  const mix = side.climate.mix
  if (mix === undefined) {
    sides.push(sideOf(side.surface, side.climate))
    return new Uint8Array(n).fill(sides.length - 1)
  }
  const a = gather(mix.a, sides)
  const b = gather(mix.b, sides)
  return a.map((v, cell) => (mix.toB[cell] === 1 ? b[cell] : v))
}

const looks = new WeakMap<object, { surface: Surface; look: ReliefLook }>()

export function reliefLookOf(surface: Surface, climate: Climate | undefined): ReliefLook {
  const by = climate ?? surface
  const hit = looks.get(by)
  if (hit !== undefined && (hit.surface === surface || hit.surface.height === surface.height)) {
    return hit.look
  }
  const sides: ReliefSide[] = []
  let pick: Uint8Array | null = null
  if (climate?.mix === undefined) {
    sides.push(sideOf(surface, climate))
  } else {
    pick = gather({ surface, climate }, sides)
  }
  const look: ReliefLook = { sides, pick, air: airOf(surface, climate) }
  looks.set(by, { surface, look })
  return look
}
