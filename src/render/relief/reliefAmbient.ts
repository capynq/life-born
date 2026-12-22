import { nearestColour, PALETTE_RGB } from '../palette'
import { NIGHT_AT, RAMP_ROW } from './materials.constants'

/* A world with no sun near it (a rogue) climbs from each material's night colour only as far as its fourth step, in four steps. */
export const AMBIENT_LADDER = 4
const TOP_STEP = 3
const ladders = new WeakMap<Uint8Array, Uint8Array>()

export function ambientSteps(ramps: Uint8Array): Uint8Array {
  let out = ladders.get(ramps)
  if (out === undefined) {
    const rows = ramps.length / RAMP_ROW
    out = new Uint8Array(rows * AMBIENT_LADDER)
    for (let row = 0; row < rows; row++) {
      const lo = ramps[row * RAMP_ROW + NIGHT_AT] * 3
      const hi = ramps[row * RAMP_ROW + TOP_STEP] * 3
      for (let k = 0; k < AMBIENT_LADDER; k++) {
        const f = k / (AMBIENT_LADDER - 1)
        const mix = (c: number): number => PALETTE_RGB[lo + c] + (PALETTE_RGB[hi + c] - PALETTE_RGB[lo + c]) * f
        out[row * AMBIENT_LADDER + k] = nearestColour(mix(0), mix(1), mix(2))
      }
    }
    ladders.set(ramps, out)
  }
  return out
}
