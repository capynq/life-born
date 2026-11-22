import type { PlanetSpec } from '../systems/types'
import type { SelfKind } from './selfKind'
import type { SelfRigs } from './closeSelfRigs'

export interface SelfCompanion {
  mass: number
  dwarf: boolean
  angle: number
}

export type DiscPhase = 'gas' | 'belt'

/* What the sim knows about the body a self close-up shows: all of it read from frame columns, none of it invented. omega is the signed angular velocity now (rad per real second); lambda is a hole's signed Eddington ratio (sign = disc sense); axis is a hole's jet axis as a screen angle. */
export interface SelfRogue {
  spec: PlanetSpec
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
  protostar: boolean
  omega: number
  periodS: number
  pulsar: boolean
  beam: number
  lambda: number
  jet: boolean
  wind: boolean
  axis: number
  disc: DiscPhase | null
  companion: SelfCompanion | null
  rogue: SelfRogue | null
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
}
