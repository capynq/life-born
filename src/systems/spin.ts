import { Kind } from '../sim/bodies'
import { GAME_MASS_PER_SUN } from './star'

/* Rotation of stars and stellar remnants from stored reference values plus age (LB-77, docs/design/2026-11-22-close-ups-for-every-body.md). A body keeps a signed angular velocity at a reference (rad per real second, sign = sense) and its age at that reference. Stars brake as P^2 = P_ref^2 + beta (age - ref) (Skumanich: dOmega/dt ~ -Omega^3); neutron stars brake by the same form with the dipole beta = 2 (B / 3.2e19 G)^2. Giants spread their angular momentum over a swollen radius, and every body is capped at breakup. Masses are game masses on the m/12 scale the map draws (owner, 2026-11-22). */

export const SEC_PER_GAME_S = 2.78e6 * 3.156e7
export const DAY_S = 86400
export const SALPETER_GAME_S = 45 / 2.78
export const NS_BIRTH_MASS = 4.2
export const NS_B0_G = Math.pow(10, 12.5)
const SUN_TEMP_K = 5772
const KRAFT_K = 6250
const BETA_SUN = 2.88e-5
const BETA_HOT = 0.002 * BETA_SUN
const COOL_FLOOR_K = 3000
const G_SI = 6.674e-11
const M_SUN_KG = 1.989e30
const R_SUN_M = 6.957e8
const LOCK_MIN_DAYS = 1
const LOCK_MAX_DAYS = 10
const HOT_SHARE_MIN = 0.1
const HOT_SHARE_MAX = 0.6
const GIANT_FROM = 0.9
const GIANT_SWELL = 49
const WD_TYPICAL_DAYS = 1.5
const WD_PROGENITOR_DAYS = 1
const WD_EXPONENT = 0.2
const WD_MAX_DAYS = 20
const WD_SUNS = 0.6
const WD_RADIUS_SUN = 0.0125
const NS_TYPICAL_S = 0.2
const NS_PROGENITOR_DAYS = 2
const NS_EXPONENT = 0.5
const NS_MAX_S = 1
const NS_SUNS = 1.4
const NS_RADIUS_M = 1.2e4
const NS_FIELD_DECAY_MASS = 0.01
const NS_DEATH_FIELD_PER_P2 = 0.17e12
const NS_DIPOLE_G = 3.2e19
const NS_EQUILIBRIUM_S = 1.9e-3
const NS_EQUILIBRIUM_FIELD_G = 1e9
const NS_FASTEST_S = 1.4e-3
const MERGER_SHARE = 0.5
const GYRATION: Record<number, number> = { [Kind.Star]: 0.1, [Kind.WhiteDwarf]: 0.2, [Kind.NeutronStar]: 0.35 }

export function suns(mass: number): number {
  return Math.min(3, Math.max(0.1, mass / GAME_MASS_PER_SUN))
}

export function starTempK(mass: number): number {
  return SUN_TEMP_K * Math.pow(suns(mass), 0.57)
}

function radiusM(kind: number, mass: number): number {
  if (kind === Kind.NeutronStar) {
    return NS_RADIUS_M
  }
  if (kind === Kind.WhiteDwarf) {
    return WD_RADIUS_SUN * R_SUN_M
  }
  return Math.pow(suns(mass), 0.8) * R_SUN_M
}

function physicalSuns(kind: number, mass: number): number {
  if (kind === Kind.NeutronStar) {
    return NS_SUNS
  }
  return kind === Kind.WhiteDwarf ? WD_SUNS : suns(mass)
}

export function breakupOmega(kind: number, mass: number): number {
  const r = radiusM(kind, mass)
  return Math.sqrt((8 * G_SI * physicalSuns(kind, mass) * M_SUN_KG) / (27 * r * r * r))
}

export function starBeta(mass: number): number {
  const t = Math.max(COOL_FLOOR_K, starTempK(mass))
  return t >= KRAFT_K ? BETA_HOT : BETA_SUN * ((KRAFT_K - t) / (KRAFT_K - SUN_TEMP_K))
}

export function nsField(mass: number): number {
  return NS_B0_G / (1 + Math.max(0, mass - NS_BIRTH_MASS) / NS_FIELD_DECAY_MASS)
}

export function nsBeta(mass: number): number {
  const b = nsField(mass) / NS_DIPOLE_G
  return 2 * b * b
}

export function nsDeathPeriod(mass: number): number {
  return Math.sqrt(nsField(mass) / NS_DEATH_FIELD_PER_P2)
}

function betaOf(kind: number, mass: number): number {
  if (kind === Kind.Star) {
    return starBeta(mass)
  }
  return kind === Kind.NeutronStar ? nsBeta(mass) : 0
}

export function giantSwell(fuel: number): number {
  const s = Math.min(1, Math.max(0, (fuel - GIANT_FROM) / (1 - GIANT_FROM)))
  return 1 + GIANT_SWELL * s * s
}

/* Birth rotation from the coherence u in [0, 1] of the gas the star forms from. A cool star is disc-locked: more coherent gas means a longer-lived disc and a slower start, 1 to 10 days. A hot star has no lock and starts at 10% to 60% of breakup, faster with more coherence. */
export function birthOmega(mass: number, u: number, sense: number): number {
  const w = Math.min(1, Math.max(0, u))
  const sign = sense < 0 ? -1 : 1
  const cap = breakupOmega(Kind.Star, mass)
  if (starTempK(mass) >= KRAFT_K) {
    return sign * cap * (HOT_SHARE_MIN + (HOT_SHARE_MAX - HOT_SHARE_MIN) * w)
  }
  const days = LOCK_MIN_DAYS * Math.pow(LOCK_MAX_DAYS / LOCK_MIN_DAYS, w)
  return sign * Math.min(cap, (2 * Math.PI) / (days * DAY_S))
}

export function defaultOmega(kind: number, mass: number): number {
  if (kind === Kind.Star) {
    return birthOmega(mass, 0.5, 1)
  }
  if (kind === Kind.WhiteDwarf) {
    return (2 * Math.PI) / (WD_TYPICAL_DAYS * DAY_S)
  }
  return kind === Kind.NeutronStar ? (2 * Math.PI) / NS_TYPICAL_S : 0
}

/* The signed angular velocity now. A body with rot 0 (born before LB-77, or with no rule) reads as the default for its kind, born at age 0. */
export function omegaNow(kind: number, mass: number, age: number, rot: number, rotAge: number, fuel = 0): number {
  const ref = rot !== 0 ? rot : defaultOmega(kind, mass)
  if (ref === 0) {
    return 0
  }
  const pRef = (2 * Math.PI) / Math.abs(ref)
  const since = Math.max(0, age - (rot !== 0 ? rotAge : 0))
  const p = Math.sqrt(pRef * pRef + betaOf(kind, mass) * since * SEC_PER_GAME_S)
  const swell = kind === Kind.Star ? giantSwell(fuel) : 1
  const w = Math.min(breakupOmega(kind, mass), (2 * Math.PI) / (p * swell * swell))
  return ref < 0 ? -w : w
}

export function periodS(omega: number): number {
  return omega === 0 ? Infinity : (2 * Math.PI) / Math.abs(omega)
}

/* A remnant's rotation from its progenitor's rotation at death (main-sequence equivalent): the observed scale, white dwarfs about 1.5 d and young neutron stars about 0.2 s, ranked by the progenitor's own period and capped at breakup. Literal angular-momentum conservation would give minutes, because core and envelope decouple on the giant branch. */
export function remnantOmega(kind: number, mass: number, progenitorOmega: number): number {
  const sign = progenitorOmega < 0 ? -1 : 1
  const progenitorDays = periodS(progenitorOmega === 0 ? defaultOmega(Kind.Star, GAME_MASS_PER_SUN) : progenitorOmega) / DAY_S
  if (kind === Kind.WhiteDwarf) {
    const p = Math.min(WD_MAX_DAYS, WD_TYPICAL_DAYS * Math.pow(progenitorDays / WD_PROGENITOR_DAYS, WD_EXPONENT)) * DAY_S
    return sign * Math.min(breakupOmega(kind, mass), (2 * Math.PI) / p)
  }
  if (kind === Kind.NeutronStar) {
    const p = Math.min(NS_MAX_S, NS_TYPICAL_S * Math.pow(progenitorDays / NS_PROGENITOR_DAYS, NS_EXPONENT))
    return sign * Math.min(breakupOmega(kind, mass), (2 * Math.PI) / p)
  }
  return 0
}

export function mergerOmega(mass: number, sense: number): number {
  return (sense < 0 ? -1 : 1) * MERGER_SHARE * breakupOmega(Kind.Star, mass)
}

export function nsEquilibriumPeriod(mass: number): number {
  return Math.max(NS_FASTEST_S, NS_EQUILIBRIUM_S * Math.pow(nsField(mass) / NS_EQUILIBRIUM_FIELD_G, 6 / 7))
}

/* A meal spins a body up by the Keplerian angular momentum it brings to the surface, dOmega = (dm / (k^2 M)) Omega_crit, keeping the sense, up to breakup; a neutron star stops at the spin equilibrium of its field, which the meal has buried (recycling). */
export function accretedOmega(kind: number, mass: number, omega: number, meal: number): number {
  const k2 = GYRATION[kind]
  if (k2 === undefined || !(meal > 0) || !(mass > 0)) {
    return omega
  }
  const total = mass + meal
  const cap = breakupOmega(kind, total)
  const sign = omega < 0 ? -1 : 1
  let w = Math.abs(omega) + (meal / (k2 * total)) * cap
  if (kind === Kind.NeutronStar) {
    w = Math.min(w, Math.max(Math.abs(omega), (2 * Math.PI) / nsEquilibriumPeriod(total)))
  }
  return sign * Math.min(cap, w)
}

export function pulsarOn(mass: number, omega: number): boolean {
  return periodS(omega) < nsDeathPeriod(mass)
}

/* The Eddington ratio of a hole fed at rate (game mass per game-s): rate t_Salpeter / M, so the mass scale cancels. */
export function eddingtonRatio(rate: number, mass: number): number {
  return mass > 0 ? (rate * SALPETER_GAME_S) / mass : 0
}

export interface Rotation {
  omega: number
  periodS: number
  pulsar: boolean
}

/* A body's rotation now from frame or body columns; fuel is a star's life column (giants swell). pulsar is set only for a neutron star above its death line. */
export function rotationNow(kind: number, mass: number, age: number, fuel: number, rot: number, rotAge: number): Rotation {
  const omega = omegaNow(kind, mass, age, rot, rotAge, kind === Kind.Star ? fuel : 0)
  return { omega, periodS: periodS(omega), pulsar: kind === Kind.NeutronStar && pulsarOn(mass, omega) }
}
