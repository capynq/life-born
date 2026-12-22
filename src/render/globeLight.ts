import { subSolarLatitude } from '../surface/season'
import { C } from './palette'

/* How a globe is held and lit, shared by every way one is drawn: the small globes (globe.ts), the close-up (closeGlobe.ts) and the solid worlds' ground (relief). */
export const DEFAULT_TILT = 0.41
export const DEFAULT_DAY_LENGTH = 60
export const LIGHT_Z = 0.55
export const SHADE_STEPS = 4
export const DITHER_BAND = 0.15
export const HEAT_DAY_GLOW = 0.22
export const HEAT_NIGHT_GLOW = 0.4
export const LAVA_GLOW_INDEX = C.lavaBright
export const FRESH_GLOW = 1
export const RIM_DAY = C.cyan
export const RIM_NIGHT = C.indigo
export const RIM_DAY_PALE = C.steel
export const RIM_NIGHT_PALE = C.navy
export const TWILIGHT_BAND = 0.06
export const TAU = 2 * Math.PI
export const CLOUD_DAY_RAMP = [C.slate, C.haze, C.mist, C.white] as const
export const CLOUD_NIGHT = C.navy
export const RING_RAMP = [C.haze, C.mist, C.sand, C.white] as const
export const RING_DARK = C.slate
export const RING_BANDS_PER_RADIUS = 29
export const GIANT_SHEAR = 0.15
export const GIANT_CLASSES = new Set(['gas-giant', 'ice-giant', 'greenhouse'])

export interface GlobeLight {
  x: number
  y: number
  z: number
}

export function globeLightInto(
  out: GlobeLight,
  lightDir: { x: number; y: number },
  tilt: number,
  axialTilt: number,
  season: number | undefined,
): GlobeLight {
  const ct = Math.cos(tilt)
  const st = Math.sin(tilt)
  let lx = lightDir.x
  let ly = -lightDir.y
  const ll = Math.hypot(lx, ly, LIGHT_Z)
  lx /= ll
  ly /= ll
  let lz = LIGHT_Z / ll
  if (season !== undefined && axialTilt !== 0) {
    const sd = Math.sin(subSolarLatitude(axialTilt, season))
    ly += sd * ct
    lz += -sd * st
    const nl = Math.hypot(lx, ly, lz)
    lx /= nl
    ly /= nl
    lz /= nl
  }
  out.x = lx
  out.y = ly
  out.z = lz
  return out
}

/* The rotation that keeps longitude 0 of the map under the light: a tidally locked world shows its star the same face whichever way the light falls. */
export function lockedRotation(lightDir: { x: number; y: number }): number {
  const ly = -lightDir.y
  const ll = Math.hypot(lightDir.x, ly, LIGHT_Z)
  const lx = lightDir.x / ll
  const lz = LIGHT_Z / ll
  return -Math.atan2((ly / ll) * Math.sin(DEFAULT_TILT) + lz * Math.cos(DEFAULT_TILT), lx)
}
