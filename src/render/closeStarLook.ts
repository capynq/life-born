import { DAY_S, starTempK } from '../systems/spin'
import { breakupShare, isBrownDwarf, oblateAt } from '../systems/rareStars'
import { SPIN_DISC } from '../systems/rareStars.constants'
import { BLUE_FROM_K, DWARF_LOOKS } from './star.constants'
import { COVER_FIRST, COVER_RATIO, COVER_STEPS, ORANGE_FROM_K, SUN_FROM_K, WHITE_FROM_K, YOUNG_K, type StarKind } from './closeStar.constants'
import { spinLeanOf } from './rare/gasDisc'
import { gatheredOf } from './starSize'

/* How a star looks close up, from what the sim knows. Its heat is the map's (mass on the m/12 scale, owner 2026-11-22) and picks its kind. Spots follow the Rossby number Ro = P / tau_c: none above the Kraft break (about 6,250 K), about 0.3% of the disc for a Sun, up to 20% for a fast red dwarf. */

export interface StarSurfaceLook {
  kind: StarKind
  /* How spotted, 0 to COVER_STEPS. */
  spots: number
  oblate: number
  /* How a star flattened by its spin leans on the screen (radians). */
  lean?: number
  seed: number
}

export interface StarLookInput {
  id: number
  mass: number
  giant: boolean
  omega: number
  age?: number
  /* A giant deep in its own soot. */
  carbon?: boolean
}

const KRAFT_K = 6250
const SUN_K = 5772
const TAU_C_SUN_DAYS = 12
const RO_SUN = 25 / TAU_C_SUN_DAYS
const SPOT_SUN = 0.003
const SPOT_MAX = 0.2
/* The share of its break-up spin from which a heavy star is seen to lean. */
const LEAN_FROM = 0.5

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

/* Steps, so that a star whose spin slows does not have its surface made again each second. */
export function coverStep(cover: number): number {
  return cover < COVER_FIRST ? 0 : Math.min(COVER_STEPS, 1 + Math.floor(Math.log(cover / COVER_FIRST) / Math.log(COVER_RATIO)))
}

/* One speed-up for every star: a day becomes DISPLAY_DAY_S seconds, never less than DISPLAY_FLOOR_S per turn, so a fast rotator does not strobe. */
export function displayPeriodS(trueSeconds: number): number {
  return Math.max(DISPLAY_FLOOR_S, (trueSeconds / DAY_S) * DISPLAY_DAY_S)
}

export function starKindOf(tempK: number): StarKind {
  return tempK >= BLUE_FROM_K ? 'blue' : tempK >= WHITE_FROM_K ? 'white' : tempK >= SUN_FROM_K ? 'sun' : tempK >= ORANGE_FROM_K ? 'orange' : 'red'
}

export function starSurfaceLook(input: StarLookInput): StarSurfaceLook {
  const { id, mass, giant, omega } = input
  if (giant) {
    return { kind: input.carbon === true ? 'carbon' : 'giant', spots: 0, oblate: 0, seed: id }
  }
  const brown = isBrownDwarf(mass)
  const own = starTempK(mass)
  const gathered = gatheredOf(input.age ?? Infinity)
  const young = Math.min(own, YOUNG_K)
  const period = omega === 0 ? Infinity : (2 * Math.PI) / Math.abs(omega)
  const ratio = breakupShare(mass, omega)
  const lean = mass < SPIN_DISC.least ? 0 : spinLeanOf(id) * Math.min(1, Math.max(0, (ratio - LEAN_FROM) / (SPIN_DISC.from - LEAN_FROM)))
  const look: StarSurfaceLook = { kind: brown ? 'brown' : starKindOf(young + (own - young) * gathered), spots: brown || gathered < 1 ? 0 : coverStep(spotCoverOf(own, period / DAY_S)), oblate: oblateAt(ratio), seed: id }
  if (lean !== 0) {
    look.lean = lean
  }
  return look
}

/* The same, when all that is known of its spin is how flat it makes the star. */
export function flatLookOf(id: number, mass: number, oblate: number): StarSurfaceLook {
  return { kind: starKindOf(starTempK(mass)), spots: 0, oblate, lean: spinLeanOf(id), seed: id }
}

const DWARF_KINDS = ['dwarf0', 'dwarf1', 'dwarf2', 'dwarf3'] as const

/* A dead star: no spots, wide faint mottling turning with the spin, in the colour of its heat. */
export function dwarfSurfaceLook(id: number, tempK: number): StarSurfaceLook {
  return { kind: DWARF_KINDS[DWARF_LOOKS.findIndex((look) => tempK >= look.from)], spots: 0, oblate: 0, seed: id }
}
