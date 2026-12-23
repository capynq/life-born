import type { PairDisplay } from '../systems/pairDisplay'
import type { PlanetSpec } from '../systems/types'
import type { PairPoints } from './pairs'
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
  companion: SelfCompanion | null
  rogue: SelfRogue | null
  /* A swarm's plates stand round it: its close-up is framed to hold them, and both suns of a close `pair` inside. */
  swarm?: { pair: PairDisplay | null }
}

/* Both suns of a close pair inside one swarm, where the system view has them, grown with the zoom: A at (ax, ay), its companion at (bx, by) at radius r. */
export interface SelfTwin extends PairPoints {
  r: number
  mass: number
  accreting: boolean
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
  /* The radius of the plates round it, when it has a swarm. */
  plates?: number
  twin?: SelfTwin
}
