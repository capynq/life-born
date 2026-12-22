import { isCloudWorld, type MorphSide } from '../../surface/morphPlan'
import type { Climate, Surface } from '../../surface/types'
import { LIFE_SHADE } from '../../surface/biomes'
import { C } from '../palette'
import { airMixOf, airOf, type AirMix } from './air'
import type { Air } from './air.constants'
import { skyOf, type SkyLook } from './cloudCut'
import { DECK_STRENGTH, type DeckKind } from './deck.constants'
import { driftOf } from './deckDrift'
import { deckKindOf } from './deckPlan'
import { groundKindOf, type GroundKind } from './groundBake'
import { matTable, type TableKind } from './matTable'
import { reliefRamps } from './reliefRamps'

/* One ground a picture shows, or one cloud deck: the surface it is baked from, the materials and colours it is painted with, how hard its slopes are lit, how bright its light is, how fast each latitude of a deck drifts (null where the ground stands still), and the air over it. */
export interface ReliefSide {
  surface: Surface
  table: Uint8Array
  ramps: Uint8Array
  strength: number
  gain: number
  drift: Float32Array | null
  air: Air | null
}

/* What a world's picture is drawn from: its grounds, which of them each cell shows (null with one), its air and its clouds, the ink of what glows in it, and how much of its heat makes the whole of it glow (a deck glows from its own gaps instead). */
export interface ReliefLook {
  sides: readonly ReliefSide[]
  pick: Uint8Array | null
  air: AirMix | null
  /* Its clouds, where the ground lies under an open sky with air to hold them. */
  sky: SkyLook | null
  glowInk: number
  heatGlow: number
  /* Whether winds carry any of it: a deck, or one still closing or parting over a ground. */
  windy: boolean
}

const STRENGTH: Record<Exclude<GroundKind, DeckKind>, number> = { rock: 0.95, lava: 0.7, frozen: 0.52, shell: 0.52, desert: 0.52, land: 0.52 }
const ROCK_GAIN = 0.83

/* Life under an ice shell shows once it glows through the ice. */
function tableKind(kind: Exclude<GroundKind, DeckKind>, climate: Climate | undefined): TableKind {
  return kind === 'shell' && climate?.shade.includes(LIFE_SHADE.iceGlow) === true ? 'shellAlive' : kind
}

function sideOf(surface: Surface, climate: Climate | undefined): ReliefSide {
  if (isCloudWorld(surface)) {
    return { surface, table: matTable('deck'), ramps: reliefRamps(climate, deckKindOf(surface)), strength: DECK_STRENGTH, gain: 1, drift: driftOf(surface), air: airOf(surface, climate) }
  }
  const kind = groundKindOf(surface) as Exclude<GroundKind, DeckKind>
  return { surface, table: matTable(tableKind(kind, climate)), ramps: reliefRamps(climate), strength: STRENGTH[kind], gain: kind === 'rock' ? ROCK_GAIN : 1, drift: null, air: airOf(surface, climate) }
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
  const air = airMixOf(sides.map((side) => side.air), pick)
  const sky = climate === undefined ? null : skyOf(surface, climate, sides, pick)
  const look: ReliefLook = { sides, pick, air, sky, glowInk: isCloudWorld(surface) ? C.starRed : C.lavaBright, heatGlow: groundShare(sides, pick), windy: sides.some((side) => side.drift !== null) }
  looks.set(by, { surface, look })
  return look
}
