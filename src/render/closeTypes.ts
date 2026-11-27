import { type CloseDrawOptions } from './closeGlobe'
import type { WorldPaintSource } from './worldGlobe'
import { type CloseFrame } from './closeup'
import { type SystemSpec } from '../systems'
import { type PairDisplay } from '../systems/pairDisplay'
import { type CivLook } from '../surface/civLook'
import { CloseBodyRig } from './closeRigs'
import type { Light } from './closeFrame'
import type { SelfScene } from './closeSelfTypes'
import type { Tier } from './lod'

export interface CloseDisc {
  cx: number
  cy: number
  r: number
}

export interface CloseActor {
  layer: number
  sx: number
  sy: number
  r: number
  planetIndex: number
  moonIndex: number | null
  rig: CloseBodyRig | null
  fallback: number
  light: Light
  time: number
  draw?: CloseDrawOptions
  alpha?: number
  tier?: Tier
}

export interface CloseRing {
  cx: number
  cy: number
  r: number
}

export interface CloseSun {
  x: number
  y: number
  mass: number
  dwarf: boolean
  id: number
  time: number
  radius: number
  alpha?: number
}

export interface CloseScene {
  starId: number
  planetIndex: number | null
  moonIndex: number
  frame: CloseFrame
  actors: CloseActor[]
  rings: CloseRing[]
  suns: CloseSun[]
  self?: SelfScene
  drawnPlanets?: number
}

export interface CloseInput {
  starId: number
  spec: SystemSpec
  starSeed: number
  planetIndex: number
  moonIndex: number
  mass: number
  sunKind?: 'star' | 'dwarf'
  metals?: number
  age?: number
  zoom: number
  time: number
  viewW: number
  viewH: number
  viewLon?: number
  clouds?: boolean
  pair?: PairDisplay | null
  shiftX?: number
  shiftY?: number
  slots?: { mask: number; cut: number; forming: number }
  life?: (planetIndex: number) => number
  civ?: (planetIndex: number) => CivLook | undefined
  /* A home world's Countries or Cities view on its planet's globe (LB-124 W4), by the planet's slot. */
  world?: (slot: number) => WorldPaintSource | undefined
}
