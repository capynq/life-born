import type { StarSurfaceLook } from './closeStarLook'

/* A white dwarf close up is framed like a planet: a smooth sphere with limb darkening and a faint mottling that turns with its spin, hot blue-white when young and cooling toward yellow and orange with age. */

export const WD_RADIUS_PX = 80
export const WD_BASE_PX = 1
export const WD_START_K = 18000
export const WD_COOL_S = 150
export const WD_COOL_POWER = 0.75
export const WD_FLOOR_K = 4200

export function whiteDwarfTempK(age: number): number {
  return Math.max(WD_FLOOR_K, WD_START_K * Math.pow(1 + Math.max(0, age) / WD_COOL_S, -WD_COOL_POWER))
}

/* The surface a white dwarf shows: no spots, wide faint mottling turning with the spin, mild limb darkening. */
export function whiteDwarfLook(id: number, age: number): StarSurfaceLook {
  return { tempK: whiteDwarfTempK(age), spotCover: 0, cellFrac: 0.28, cellContrast: 0.3, limbU: 0.6, oblate: 0, seed: id, level: 0.64 }
}
