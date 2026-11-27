import { GALAXY_A, SMBH, STAR_FORMATION, STELLAR } from '../config'
import { Kind } from '../sim/bodies'
import type { PairDisplay } from '../systems/pairDisplay'
import { GAME_MASS_PER_SUN } from '../systems/star'
import { formatCount, formatMagnitude, formatSignificant } from './describeFormat'

/* The one scale every shown mass reads on (owner 2026-11-23 and 2026-11-24, LB-22). Labels only: the sim keeps its game masses, and lifetimes, colours and orbits keep reading them as m/12 suns.
   Stars: true (m/12) up to 1.5 suns, then L = s + c (s - 1.5)^2 with s = m/12, c fixed so the supernova threshold STELLAR.wdMax (35 game mass) reads 8. The curve is smooth (slope 1 at the knee), rises monotonically and stays finite for merged stars: the top birth (40) reads 11.9 and the black-hole threshold (60) reads 36.
   White dwarfs: the sim range wdBase + wdSlope * imfMinMass .. wdLimit maps linearly onto 0.6 .. 1.4 (the Chandrasekhar limit). Neutron stars: nsMass .. nsLimit onto 1.4 .. 2.2. Holes, stellar and central alike: 5 at the neutron-star collapse mass nsLimit, then the white dwarf slope per game mass, so one monotone map reads every hole and a promotion changes nothing. Out of range, a remnant is clamped to its range (below, scaled down from its low end).
   Galaxy scale (owner, 2026-11-21): each light stands for about 100 million stars, so a galaxy reads the sum of its lights' readings times LIGHT_STARS. A central hole reads in millions of suns, proportional to its game mass: the SMBH floor (150) reads 4 million, like the Milky Way's. */
export const TRUE_UP_TO_SUNS = 1.5
export const SUPERNOVA_SUNS = 8
export const WD_MIN_SUNS = 0.6
export const WD_MAX_SUNS = 1.4
export const NS_MIN_SUNS = 1.4
export const NS_MAX_SUNS = 2.2
export const HOLE_MIN_SUNS = 5
export const LIGHT_STARS = 1e8
export const CENTRAL_FLOOR_SUNS = 4e6

const KNEE_GAME = TRUE_UP_TO_SUNS * GAME_MASS_PER_SUN
const SUPERNOVA_EXCESS = STELLAR.wdMax / GAME_MASS_PER_SUN - TRUE_UP_TO_SUNS
const STRETCH = (SUPERNOVA_SUNS - STELLAR.wdMax / GAME_MASS_PER_SUN) / (SUPERNOVA_EXCESS * SUPERNOVA_EXCESS)
const WD_FLOOR_GAME = STELLAR.wdBase + STELLAR.wdSlope * STAR_FORMATION.imfMinMass
const WD_SLOPE = (WD_MAX_SUNS - WD_MIN_SUNS) / (STELLAR.wdLimit - WD_FLOOR_GAME)
const CENTRAL_SUNS_PER_GAME = CENTRAL_FLOOR_SUNS / SMBH.floorMass
const NS_SLOPE = (NS_MAX_SUNS - NS_MIN_SUNS) / (GALAXY_A.nsLimit - STELLAR.nsMass)

export function starSuns(gameMass: number): number {
  const s = gameMass / GAME_MASS_PER_SUN
  if (gameMass <= KNEE_GAME) {
    return s
  }
  const over = s - TRUE_UP_TO_SUNS
  return s + STRETCH * over * over
}

export function whiteDwarfSuns(gameMass: number): number {
  if (gameMass < WD_FLOOR_GAME) {
    return (WD_MIN_SUNS * gameMass) / WD_FLOOR_GAME
  }
  return Math.min(WD_MAX_SUNS, WD_MIN_SUNS + WD_SLOPE * (gameMass - WD_FLOOR_GAME))
}

export function neutronStarSuns(gameMass: number): number {
  if (gameMass < STELLAR.nsMass) {
    return (NS_MIN_SUNS * gameMass) / STELLAR.nsMass
  }
  return Math.min(NS_MAX_SUNS, NS_MIN_SUNS + NS_SLOPE * (gameMass - STELLAR.nsMass))
}

export function holeSuns(gameMass: number): number {
  return HOLE_MIN_SUNS + WD_SLOPE * Math.max(0, gameMass - GALAXY_A.nsLimit)
}

/* A body's mass in labelled suns, by kind. Planets have no solar reading and are not asked; a gas cloud reads on the star scale, so a cloud of the lightest stars' mass reads a fraction of a sun. */
export function massSuns(kind: number, gameMass: number): number {
  switch (kind) {
    case Kind.WhiteDwarf:
      return whiteDwarfSuns(gameMass)
    case Kind.NeutronStar:
      return neutronStarSuns(gameMass)
    case Kind.BlackHole:
      return holeSuns(gameMass)
    default:
      return starSuns(gameMass)
  }
}

export function sunsText(suns: number): string {
  return formatMagnitude(suns)
}

export function massSunsText(kind: number, gameMass: number): string {
  return sunsText(massSuns(kind, gameMass))
}

/* A pair's two stars on the one scale: in the white dwarf and accreting stages A is a dwarf and reads by the dwarf map. The pair's total is the sum of the two readings, not the reading of the summed mass. */
export function pairSuns(pair: PairDisplay): { a: number; b: number } {
  const aDead = pair.stage === 'wdStar' || pair.stage === 'accreting'
  return { a: aDead ? whiteDwarfSuns(pair.mA) : starSuns(pair.mA), b: starSuns(pair.mB) }
}

export function centralHoleSuns(gameMass: number): number {
  return CENTRAL_SUNS_PER_GAME * gameMass
}

const WORD_UNITS: readonly { size: number; word: string }[] = [
  { size: 1e6, word: 'million' },
  { size: 1e9, word: 'billion' },
  { size: 1e12, word: 'trillion' },
]
const WORD_ROLLOVER = 1000

/* A big count in words: from a million up, two significant figures of the largest unit that holds it (million, billion, trillion), moving up a unit when the figure would round to 1000; below a million, the plain count. */
export function sunsWords(suns: number): string {
  if (suns < WORD_UNITS[0].size) {
    return formatCount(suns)
  }
  let at = 0
  while (at + 1 < WORD_UNITS.length && suns >= WORD_UNITS[at + 1].size) {
    at++
  }
  while (at + 1 < WORD_UNITS.length && Math.round(suns / WORD_UNITS[at].size) >= WORD_ROLLOVER) {
    at++
  }
  return `${formatSignificant(suns / WORD_UNITS[at].size)} ${WORD_UNITS[at].word}`
}
