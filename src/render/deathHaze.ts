import type { CloudLayer } from './cloudLayer'
import { smoothstep } from './bangFx'
import { HAZE_GONE_PX, MEMORY_RAMP_S, MEMORY_TAU_S, PLANETARY_GAIN, REMNANT_GAIN } from './death.constants'
import { isBlast, type DeathShape } from './deathShape'
import { depositShellAt, type CloudShellLook } from './shells'

/* How much of a memory's haze stands at an age: a slow rise, then a quick fall. */
export function memoryEnvelope(age: number, duration: number): number {
  if (age < 0 || age >= duration) {
    return 0
  }
  const rise = Math.min(1, age / MEMORY_RAMP_S)
  const smooth = rise * rise * (3 - 2 * rise)
  return smooth * Math.exp(-Math.max(0, age - MEMORY_RAMP_S) / MEMORY_TAU_S)
}

/* The soft haze round a remnant or a nebula, on the cloud layer: `settled` is the little of it that stays with a cloud that lingers. */
export function depositDeathHaze(clouds: CloudLayer, shape: DeathShape, sx: number, sy: number, radiusPx: number, age: number, duration: number, share: number, settled: number, seed: number, look: CloudShellLook): void {
  const env = Math.max(memoryEnvelope(age, duration), settled) * share * (1 - smoothstep(HAZE_GONE_PX[0], HAZE_GONE_PX[1], radiusPx))
  if (isBlast(shape)) {
    depositShellAt(clouds, sx, sy, radiusPx, env * REMNANT_GAIN, look, seed)
  } else {
    depositShellAt(clouds, sx, sy, radiusPx, env * PLANETARY_GAIN, look, seed)
  }
}
