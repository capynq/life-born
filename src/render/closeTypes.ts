import type { CloseDrawOptions } from './closeGlobe'
import type { ColonyLook } from './colonies/colonyRule'
import type { WorldPaintSource } from './worldGlobe'
import type { CloseFrame } from './closeup'
import type { SystemSpec } from '../systems'
import type { PairDisplay } from '../systems/pairDisplay'
import type { PairNow } from './pairNow'
import type { CivLook } from '../surface/civLook'
import { CloseBodyRig } from './closeBodyRig'
import type { Light } from './closeFrame'
import type { SelfScene } from './closeSelfTypes'
import type { Tier } from './lod'
import type { Look } from './planetGeometry'
import type { CometLight, CometLook } from './cometBody'
import type { ImpactMark } from './impactFlash'
import type { WorldWear } from '../systems/rareWorlds'
import type { DiscPlace } from './birthDisc/discPlace'
import type { MoonPlane } from './moonPlane'

export interface CloseActor {
  layer: number
  sx: number
  sy: number
  r: number
  planetIndex: number
  moonIndex: number | null
  rig: CloseBodyRig | null
  /* The class's two tones, until its own surface is made. */
  fallback: Look
  /* A moon's one pixel while it is too small for a globe. */
  ink?: number
  light: Light
  time: number
  draw?: CloseDrawOptions
  /* A world still in its class's two tones, as the map draws it there. */
  flat?: boolean
  alpha?: number
  tier?: Tier
  /* The disc a young giant still wears. */
  disc?: DiscPlace | null
  /* What its star or its youth has made of it, and the world's own key. */
  wear?: Readonly<WorldWear> | null
  m0?: number
  /* How much of its own ring is out of the disc it was born in, where `disc` does not say. */
  ringShare?: number
}

export interface CloseRing {
  cx: number
  cy: number
  r: number
  alpha?: number
  plane?: MoonPlane
}

/* The comet a close-up is built around (LB-129 P2): where its nucleus sits on screen, its radius there, what the picture reads and the light toward the star. `key` is the row key, so the system view skips the head drawn here. */
export interface CometScene {
  key: number
  cx: number
  cy: number
  r: number
  look: CometLook
  light: CometLight
}

export interface CloseScene {
  starId: number
  planetIndex: number | null
  moonIndex: number
  frame: CloseFrame
  actors: CloseActor[]
  rings: CloseRing[]
  self?: SelfScene
  comet?: CometScene
  /* A landing on the planet in this scene, in its face coordinates (LB-129 P3); drawn over the planet's actor. */
  impact?: ImpactMark
  drawnPlanets?: number
}

export interface CloseInput {
  starId: number
  spec: SystemSpec
  starSeed: number
  planetIndex: number
  moonIndex: number
  mass: number
  metals?: number
  age?: number
  zoom: number
  time: number
  viewW: number
  viewH: number
  /* The height above a card, which sizes and places what is framed; the whole view when absent. */
  freeH?: number
  viewLon?: number
  clouds?: boolean
  pair?: PairDisplay | null
  /* The star no longer burns. */
  dead?: boolean
  /* The pair as the map draws it now. */
  now?: PairNow | undefined
  shiftX?: number
  shiftY?: number
  slots?: { mask: number; cut: number; forming: number }
  life?: (planetIndex: number) => number
  civ?: (planetIndex: number) => CivLook | undefined
  /* The colony on a planet, by its slot (LB-143). */
  colony?: (slot: number) => ColonyLook | null
  /* The base on a moon, by its planet's slot and its place among the moons. */
  moonBase?: (slot: number, moon: number) => ColonyLook | null
  /* A home world's Countries or Cities view on its planet's globe (LB-124 W4), by the planet's slot. */
  world?: (slot: number) => WorldPaintSource | undefined
}
