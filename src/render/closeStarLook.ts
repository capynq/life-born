import { DAY_S, breakupOmega, starTempK } from '../systems/spin'
import { Kind } from '../sim/bodies'

/* How a star's close-up looks, from what the sim knows. Temperature is the map dot's (mass on the m/12 scale, owner 2026-11-22). Spots follow the Rossby number Ro = P / tau_c: none above the Kraft break (about 6,250 K), about 0.3% of the disc for a Sun, up to 20% for a fast red dwarf. Cell size follows the pressure scale height over the radius: about 2% of the radius for a dwarf, a quarter of it for a giant. */

export interface StarSurfaceLook {
  tempK: number
  spotCover: number
  cellFrac: number
  cellContrast: number
  limbU: number
  oblate: number
  seed: number
  level?: number
}

export interface StarLookInput {
  id: number
  mass: number
  giant: boolean
  omega: number
  protostar?: boolean
}

const KRAFT_K = 6250
const SUN_K = 5772
const TAU_C_SUN_DAYS = 12
const RO_SUN = 25 / TAU_C_SUN_DAYS
const SPOT_SUN = 0.003
const SPOT_MAX = 0.2
export const GIANT_TEMP_K = 3500
const DWARF_CELL = 0.02
const GIANT_CELL = 0.25

export const DISPLAY_DAY_S = 2
export const DISPLAY_FLOOR_S = 2

export function spotCoverOf(tempK: number, periodDays: number): number {
  if (tempK >= KRAFT_K || !(periodDays > 0)) {
    return 0
  }
  const tauC = TAU_C_SUN_DAYS * Math.pow(SUN_K / tempK, 3)
  const ro = periodDays / tauC
  return Math.min(SPOT_MAX, SPOT_SUN * Math.pow(RO_SUN / ro, 2))
}

/* One speed-up for every star: a day becomes DISPLAY_DAY_S seconds, never less than DISPLAY_FLOOR_S per turn, so a fast rotator does not strobe. */
export function displayPeriodS(trueSeconds: number): number {
  return Math.max(DISPLAY_FLOOR_S, (trueSeconds / DAY_S) * DISPLAY_DAY_S)
}

export function limbDarkeningOf(tempK: number, giant: boolean): number {
  const hot = Math.min(1, Math.max(0, (tempK - 3500) / 4500))
  return giant ? 0.9 : 0.85 - 0.55 * hot
}

export function starSurfaceLook(input: StarLookInput): StarSurfaceLook {
  const { mass, giant, omega } = input
  const tempK = giant ? GIANT_TEMP_K : starTempK(mass)
  const period = omega === 0 ? Infinity : (2 * Math.PI) / Math.abs(omega)
  const ratio = giant ? 0 : Math.min(1, Math.abs(omega) / breakupOmega(Kind.Star, mass))
  return {
    tempK,
    spotCover: giant ? 0 : spotCoverOf(tempK, period / DAY_S),
    cellFrac: giant ? GIANT_CELL : DWARF_CELL,
    cellContrast: giant ? 0.55 : 0.4,
    limbU: limbDarkeningOf(tempK, giant),
    oblate: 0.5 * ratio * ratio,
    seed: input.id,
  }
}
