import type { PlanetClass } from '../systems/types'

export const MAP_COLS = 128
export const MAP_ROWS = 64

export interface Surface {
  cls: PlanetClass
  seed: number
  cols: number
  rows: number
  height: Float32Array
  terrain: Uint8Array
  seaLevel: number
  waterFraction: number
  iceFraction: number
  lavaCells: number
  atmosphere: boolean
}
