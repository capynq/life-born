import { STELLAR } from '../config'
import { livingIsB, type PairDisplay } from './pairDisplay'
import { PAIR_DWARF_COOLING_AGE } from './pairOrbit.constants'
import { lifetimeOfMass } from './star'

/* Star 0 is A, the heavier at birth, and star 1 is B. */
export type SunIndex = 0 | 1

/* One star of a pair on its own: what its card reads and its picture is made from. */
export interface PairStar {
  sun: SunIndex
  mass: number
  dwarf: boolean
  giant: boolean
  /* The share of its fuel it has used; 1 for a dead one. */
  life: number
  /* Game seconds since it was born, and since it died: 0 while it lives, null for a death the page did not see. */
  age: number
  deadFor: number | null
  /* The time it has cooled as it is drawn. */
  cooled: number
  /* The mass a dead one had as a star; 0 for a living one. */
  progenitor: number
}

export interface PairBody {
  age: number
  /* The share of its fuel the living star has used, as the frame ships it. */
  life: number
  giant: boolean
  /* The pair's age when star A was seen to die. */
  diedAt?: number | undefined
}

/* The star a pair's own name, its dot on the map and a saved row stand for: the one that shines. */
export function leadSunOf(pair: PairDisplay): SunIndex {
  return livingIsB(pair) ? 1 : 0
}

/* The star that left a white dwarf of this mass: stellarEvolution outcomeOf read backward. */
export function progenitorOf(core: number): number {
  return Math.min(STELLAR.wdMax, Math.max(core, (core - STELLAR.wdBase) / STELLAR.wdSlope))
}

/* Both stars were born at once, so the frame's one age is theirs. It ships the life of the living lead only. The other's follows from it: B burns by its own mass from birth, as the sim counts it (stellarEvolution ageComponents), and a dead A tells by the core it left how heavy it was at its death. How long it has been dead is counted from the death where the page saw it; else the years that mass lives only guess the colour it has cooled to, as A may have gained mass. */
export function pairStarOf(pair: PairDisplay, sun: SunIndex, body: PairBody): PairStar {
  const mass = sun === 0 ? pair.mA : pair.mB
  if (sun === leadSunOf(pair)) {
    return { sun, mass, dwarf: false, giant: body.giant, life: body.life, age: body.age, deadFor: 0, cooled: 0, progenitor: 0 }
  }
  if (sun === 0) {
    const progenitor = progenitorOf(mass)
    const deadFor = body.diedAt === undefined ? null : Math.max(0, body.age - body.diedAt)
    const since = deadFor ?? Math.max(0, body.age - lifetimeOfMass(progenitor))
    return { sun, mass, dwarf: true, giant: false, life: 1, age: body.age, deadFor, cooled: Math.min(since, PAIR_DWARF_COOLING_AGE), progenitor }
  }
  const life = Math.min(1, body.age / lifetimeOfMass(mass))
  return { sun, mass, dwarf: false, giant: life >= STELLAR.giantFrom, life, age: body.age, deadFor: 0, cooled: 0, progenitor: 0 }
}
