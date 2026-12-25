import type { PairDisplay } from '../systems/pairDisplay'
import type { SunIndex } from '../systems/pairStars'
import type { Sun } from './closeSun'
import type { PlanetSpec, SystemSpec } from '../systems/types'
import type { ClosePoint } from './closeup'
import type { PairReach } from './pairMotion'
import type { PairPoints } from './pairs'
import type { PairFacts } from './sunFacts'
import type { SelfKind } from './selfKind'
import type { TouchForm } from './touchingPair'
import type { SelfRigs } from './closeSelfRigs'

export type DiscPhase = 'gas' | 'belt'

/* What the sim knows about the body a self close-up shows: all of it read from frame columns, none of it invented. omega is the signed angular velocity now (rad per real second); lambda is a hole's signed Eddington ratio (sign = disc sense); axis is a hole's jet axis as a screen angle. */
export interface SelfRogue {
  spec: PlanetSpec
  /* The whole system it was thrown out of. */
  system: SystemSpec
  light: { x: number; y: number }
  starSeed: number
  index: number
}

export interface SelfFocus {
  kind: SelfKind
  id: number
  mass: number
  age: number
  giant: boolean
  /* The share of its fuel a star has used. */
  life?: number
  protostar: boolean
  omega: number
  periodS: number
  pulsar: boolean
  beam: number
  /* The mass of the star a neutron star was, 0 or absent when it is not known. */
  progenitor?: number
  lambda: number
  jet: boolean
  wind: boolean
  axis: number
  disc: DiscPhase | null
  rogue: SelfRogue | null
  /* It is one star of a pair. */
  pair?: PairFacts
  /* A swarm's plates stand round it: its close-up is framed to hold them, and both suns of a close `pair` inside. */
  swarm?: { pair: PairDisplay | null }
}

/* Both stars of a pair on screen: their middles, their radii, the discs that keep them apart, and how far they have sunk into one envelope. */
export interface SelfSuns {
  facts: PairFacts
  at: PairPoints
  r: readonly [number, number]
  reach: PairReach
  sunk: number
  /* How far they have joined into one body that shares a skin. */
  touch: TouchForm
}

/* `rig` is the surface it is drawn with, the one it had in its pair. */
export interface SelfGhost extends Sun {
  rig: SunIndex
}

export interface SelfScene {
  focus: SelfFocus
  cx: number
  cy: number
  r: number
  realTime: number
  rigs: SelfRigs
  fade: number
  viewLon: number
  /* The middle of the paths of its worlds, where plates and a forming disc stand, when that is not the body itself. */
  heart?: ClosePoint
  /* The radius of the plates, when there is a swarm. */
  plates?: number
  suns?: SelfSuns
  /* Stars on their way into it, once those of a pair that has ended (strays.ts). */
  ghosts?: readonly SelfGhost[]
}
