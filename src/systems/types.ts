export type Composition = 'rocky' | 'icy' | 'gasGiant' | 'iceGiant' | 'subNeptune' | 'hotJupiter'

export type PlanetClass =
  | 'lava'
  | 'desert'
  | 'ocean'
  | 'temperate'
  | 'frozen'
  | 'super-earth'
  | 'gas-giant'
  | 'ice-giant'
  | 'barren'
  | 'greenhouse'
  | 'sub-neptune'
  | 'hot-jupiter'
  | 'icy-ocean'

export interface MoonSpec {
  name: string
  xm: number
  e: number
  omega: number
  m0: number
  period: number
  radiusEarth: number
}

export interface PlanetSpec {
  name: string
  index: number
  x: number
  e: number
  omega: number
  m0: number
  period: number
  composition: Composition
  massEarth: number
  radiusEarth: number
  wet: boolean
  /* Set by the page from the impact traits: an atmosphere worn away by impacts, so the world reads as bare rock. */
  bare?: boolean
  /* Set from LB-8's climate nudge: the share of its star's light the world takes in, so its warmth and zone read as if it orbited at a / sqrt(flux). Absent for an untouched world. */
  flux?: number
  /* A cold giant made by the disc breaking up, past the chain: its metals do not matter, and it may not form at all. */
  wide?: boolean
  /* Set by the page on a planet cut down to its host's ceiling: the mass it was made with, which its moons' heat still reads. */
  madeMass?: number
  moons: MoonSpec[]
}

export interface BeltSpec {
  kind: 'asteroid' | 'kuiper'
  x0: number
  x1: number
  count: number
}

export interface SystemSpec {
  designation: string
  planets: PlanetSpec[]
  belts: BeltSpec[]
}

export interface StarLight {
  lum: number
  frostAU: number
  hzInnerAU: number
  hzOuterAU: number
  frostX: number
  hzInnerX: number
  hzOuterX: number
}

/* How a world spins against its star: 'free' keeps its own day, 'locked' turns one face to the star (day equals year), 'resonant' is caught in the 3:2 spin-orbit lock of an eccentric orbit, like Mercury. */
export type PlanetLock = 'free' | 'locked' | 'resonant'

export interface PlanetState {
  aAU: number
  tempK: number
  cls: PlanetClass
  inHabitableZone: boolean
  lock?: PlanetLock
  nightFrozen?: boolean
}

export interface Offset {
  dx: number
  dy: number
}
