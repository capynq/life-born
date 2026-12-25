import { MAT_NAMES, M, type MatName } from '../mats.constants'
import { mix, smoothstep } from '../land/noise'
import { rgbOf } from './albedo'
import { MAT_HEX } from './albedo.constants'
import { DEEP_HEX, DEEP_LIGHT } from './deepSea.constants'
import type { Rgb, Sun } from './sun'

/* The materials of a town on the floor of the sea under the ice, where no season comes. */
export function sinkAlbedo(people: Partial<Record<MatName, string>>, out: Uint8Array): Uint8Array {
  for (const name of MAT_NAMES) {
    out.set(rgbOf(people[name] ?? DEEP_HEX[name] ?? MAT_HEX[name]), M[name] * 3)
  }
  return out
}

/* The light under the ice: a shimmer from right above by day, next to nothing by night. */
export function deepSun(up: number): Sun {
  const day = smoothstep(-0.1, 0.5, up)
  const between = (pair: readonly [Rgb, Rgb]): Rgb => [mix(pair[0][0], pair[1][0], day), mix(pair[0][1], pair[1][1], day), mix(pair[0][2], pair[1][2], day)]
  return { x: -0.5, y: 0.26, z: 0.826, beam: between(DEEP_LIGHT.beam), sky: between(DEEP_LIGHT.sky), lamp: DEEP_LIGHT.lamp, lamps: mix(DEEP_LIGHT.lamps[0], DEEP_LIGHT.lamps[1], day) }
}
