import { isCloudWorld, type MorphSide } from '../../surface/morphPlan'
import type { Climate, Surface } from '../../surface/types'
import { LIFE_SHADE } from '../../surface/biomes'
import { C } from '../palette'
import { DECK_STRENGTH, type DeckKind } from './deck.constants'
import { driftOf } from './deckDrift'
import { limbInkOf } from './deckRamps'
import { deckKindOf } from './deckPlan'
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

/* One ground a picture shows, or one cloud deck: the surface it is baked from, the materials and colours it is painted with, how hard its slopes are lit, how bright its light is, and how fast each latitude of a deck drifts (null where the ground stands still). */
export interface ReliefSide {
  surface: Surface
  table: Uint8Array
  ramps: Uint8Array
  strength: number
  gain: number
  drift: Float32Array | null
}

/* What a world's picture is drawn from: its grounds, which of them each cell shows (null with one), its air, the ink of what glows in it, and how much of its heat makes the whole of it glow (a deck glows from its own gaps instead). */
export interface ReliefLook {
  sides: readonly ReliefSide[]
  pick: Uint8Array | null
  air: Air | null
  glowInk: number
  heatGlow: number
  /* Whether winds carry any of it: a deck, or one still closing or parting over a ground. */
  windy: boolean
}

const STRENGTH: Record<Exclude<GroundKind, DeckKind>, number> = { rock: 0.95, lava: 0.7, frozen: 0.52, shell: 0.52, desert: 0.52, land: 0.52 }
const DUST_AIR: Air = { day: C.peach, night: C.maroon, dim: C.rust, haze: 1.1, tiny: { day: C.ochre, night: C.navy } }
const PALE_AIR: Air = { day: C.steel, night: C.navy, dim: C.steel, haze: 1.6, tiny: null }
const BLUE_AIR: Air = { day: C.cyan, night: C.indigo, dim: C.cyan, haze: 2.2, tiny: null }
const DECK_AIR: Record<DeckKind, Air> = {
  gas: { day: C.sand, night: C.navy, dim: C.steel, haze: 0.8, tiny: null },
  hot: { day: C.ember, night: C.crust, dim: C.maroon, haze: 0.6, tiny: null },
  ice: { day: C.ice, night: C.indigo, dim: C.cyan, haze: 1.8, tiny: null },
  haze: { day: C.mist, night: C.navy, dim: C.steel, haze: 2.4, tiny: null },
  smother: { day: C.sand, night: C.maroon, dim: C.rust, haze: 1.4, tiny: null },
}
const ROCK_GAIN = 0.83

/* A desert has thin, dusty air though the surface model gives it none; rock, lava and ice shells are bare. */
function airOf(surface: Surface, climate: Climate | undefined): Air | null {
  if (isCloudWorld(surface)) {
    const kind = deckKindOf(surface)
    return kind === 'gas' ? { ...DECK_AIR.gas, day: limbInkOf(climate?.tint?.family ?? 0) } : DECK_AIR[kind]
  }
  if (climate?.airless === true || surface.craters !== undefined) {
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
function tableKind(kind: Exclude<GroundKind, DeckKind>, climate: Climate | undefined): TableKind {
  return kind === 'shell' && climate?.shade.includes(LIFE_SHADE.iceGlow) === true ? 'shellAlive' : kind
}

function sideOf(surface: Surface, climate: Climate | undefined): ReliefSide {
  if (isCloudWorld(surface)) {
    return { surface, table: matTable('deck'), ramps: reliefRamps(climate, deckKindOf(surface)), strength: DECK_STRENGTH, gain: 1, drift: driftOf(surface) }
  }
  const kind = groundKindOf(surface) as Exclude<GroundKind, DeckKind>
  return { surface, table: matTable(tableKind(kind, climate)), ramps: reliefRamps(climate), strength: STRENGTH[kind], gain: kind === 'rock' ? ROCK_GAIN : 1, drift: null }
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

/* How much of a world is ground, not deck, so the glow of its heat comes and goes with the ground through a change. */
function groundShare(sides: readonly ReliefSide[], pick: Uint8Array | null): number {
  if (pick === null) {
    return sides[0].drift === null ? 1 : 0
  }
  return pick.reduce((sum, side) => sum + (sides[side].drift === null ? 1 : 0), 0) / pick.length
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
  const look: ReliefLook = { sides, pick, air: airOf(surface, climate), glowInk: isCloudWorld(surface) ? C.starRed : C.lavaBright, heatGlow: groundShare(sides, pick), windy: sides.some((side) => side.drift !== null) }
  looks.set(by, { surface, look })
  return look
}
