import type { PairDisplay } from '../systems/pairDisplay'
import { pairYears } from '../systems/pairOrbit'
import { CONTACT } from '../systems/rareBirth.constants'
import { starTempK } from '../systems/spin'
import { coverStep, spotCoverOf, starKindOf } from './closeStarLook'
import { COMPANION_SALT } from './pairs'
import type { TouchLook } from './touchingSkin'

const YEAR_DAYS = 365.25

/* The one heat of a shared skin: what both stars shine, over the ground of both. The smaller is warmed by the larger, which gives it part of its light. */
export function sharedTempK({ mA, mB }: Pick<PairDisplay, 'mA' | 'mB'>): number {
  const ground = (mass: number): number => Math.pow(mass, 2 * CONTACT.radiusExponent)
  const [a, b] = [ground(mA), ground(mB)]
  return Math.pow((a * starTempK(mA) ** 4 + b * starTempK(mB) ** 4) / (a + b), 0.25)
}

/* The skin of both: one kind, and as many spots as stars that must turn once an orbit have. */
export function touchLookOf(pair: PairDisplay, id: number, giant: boolean): TouchLook {
  const heat = sharedTempK(pair)
  return { kind: giant ? 'giant' : starKindOf(heat), seeds: [id, id ^ COMPANION_SALT], spots: giant ? 0 : coverStep(spotCoverOf(heat, pairYears(pair) * YEAR_DAYS)) }
}
