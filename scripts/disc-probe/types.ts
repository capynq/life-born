import { type Halo } from '../../src/sim/fof'

export interface Candidate {
  halo: Halo
  cx: number
  cy: number
  hole: number | null
  holeDist: number
}

export interface Tally {
  ssProbePair: number
  ssProbeOther: number
  blackHole: number
  other: number
  discAll: number
  discProbe: number
}

export interface Kin {
  vr: number
  vrRms: number
  vt: number
  vtRes: number
  sigma: number
  vOverSigma: number
}

export interface Sample {
  t: number
  survivors: number
  rHalf: number
  inR90: number
  offset: number
  dvRel: number
  hostRHalf: number
  hostDrift: number
  a: Kin
  b: Kin
  losses: Tally
}

export interface VariantRun {
  seed: number
  name: string
  available: boolean
  members: number
  r90: number
  hole: number | null
  holeDist: number
  rd: number
  vcRd: number
  period: number
  coreOffset: number
  probes: number
  pruned: number
  probeMass: number
  fieldMass: number
  launchRatio: number
  wall: number
  truncatedAt: number | null
  rows: Sample[]
}

export interface Profile {
  radii: Float64Array
  cumulative: Float64Array
}

export type MassAt = (r: number) => number

export interface FieldTable {
  reach: number
  enclosed: Float64Array
  total: number
}

export interface Centre {
  x: number
  y: number
  vx: number
  vy: number
}
