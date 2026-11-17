import { unitFrom } from './seed'

export const MAX_AXIAL_TILT = (40 * Math.PI) / 180
export const SEASON_PHASES = 8
const TAU = 2 * Math.PI

export function axialTiltRad(seed: number): number {
  return unitFrom(seed, 0x7a) * MAX_AXIAL_TILT
}

export function normalizeSeason(season: number): number {
  const s = season - Math.floor(season)
  return s
}

export function seasonBucket(season: number): number {
  return Math.round(normalizeSeason(season) * SEASON_PHASES) % SEASON_PHASES
}

export function seasonOfBucket(bucket: number): number {
  return bucket / SEASON_PHASES
}

export function subSolarLatitude(tilt: number, season: number): number {
  return tilt * Math.sin(TAU * normalizeSeason(season))
}
