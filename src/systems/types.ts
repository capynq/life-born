export type Composition = 'rocky' | 'icy' | 'gasGiant' | 'iceGiant'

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

export interface PlanetState {
  aAU: number
  tempK: number
  cls: PlanetClass
  inHabitableZone: boolean
}

export interface Offset {
  dx: number
  dy: number
}
