import type { PlanetClass } from '../systems/types'
import type { OrbitSprite } from './overlay'
import type { RingSpec } from './rings'

export const MAP_COLS = 128
export const MAP_ROWS = 64

export interface Surface {
  cls: PlanetClass
  kind?: PlanetClass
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
  glow?: Float32Array
  splash?: Float32Array
  rings?: RingSpec | null
}

export interface Climate {
  temp: Float32Array
  precip: Float32Array
  biome: Uint8Array
  river: Uint8Array
  lake: Uint8Array
  shade: Uint8Array
  filled: Float32Array
  downstream: Int32Array
  liquidFraction: number
  iceFraction: number
  /* Set on a picture part way through a change, whose shade codes reach into a joined ramp: each cell's shade as the map has it. */
  plain?: Uint8Array
  ramp?: Uint8Array
  night?: Uint8Array
  heat?: number
  airless?: boolean
  paleSky?: boolean
  /* The dots a civilisation keeps on a low orbit (LB-9 C6), drawn over the globe and not part of its map. */
  orbits?: readonly OrbitSprite[]
}
