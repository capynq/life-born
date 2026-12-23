import { Kind } from '../sim/bodies'
import type { PairDisplay } from '../systems/pairDisplay'
import { leadSunOf, pairStarOf, type PairBody, type SunIndex } from '../systems/pairStars'
import { rotationNow } from '../systems/spin'
import { WD_BASE_PX } from './closeRemnant'
import { Z0 } from './closeup'
import { COMPANION_SALT, type PairDiscs } from './pairs'
import { SMALLEST_DISC_PX } from './star.constants'
import { companionSizeAt, giantSizeAt, starBasePx } from './starSize'
import { swarmedDiscs } from './swarmSize'

/* What a close-up shows of one star of a pair (LB-137), each by its own mass, life and death, in the size the map has it at Z0 (`base`). `id` is what its surface is made from, the same as on the map. */
export interface SunFacts {
  id: number
  mass: number
  /* The time a dead one has cooled, else its age. */
  age: number
  life: number
  giant: boolean
  dwarf: boolean
  /* Game seconds a dead one has been dead, null for a death the page did not see. */
  deadFor: number | null
  omega: number
  periodS: number
  base: number
}

export interface PairFacts {
  pair: PairDisplay
  /* The star the close-up is of. */
  sun: SunIndex
  suns: readonly [SunFacts, SunFacts]
  /* A swarm's plates stand round A, or round both of a close pair. */
  plated: boolean
}

export interface SunBody extends PairBody {
  id: number
  rot: number
  rotAge: number
}

function baseOf(pair: PairDisplay, sun: SunIndex, body: PairBody, giant: boolean, plated: boolean): number {
  if (plated) {
    const discs = swarmedDiscs(pair, Z0, Infinity, body.giant)
    return sun === 0 ? discs.a : discs.b
  }
  const mass = sun === 0 ? pair.mA : pair.mB
  return giant ? giantSizeAt(body.life, mass, Z0) : sun === 0 ? starBasePx(mass, body.age) : companionSizeAt(pair, Z0, body.age)
}

function sunFactsOf(pair: PairDisplay, sun: SunIndex, body: SunBody, plated: boolean): SunFacts {
  const star = pairStarOf(pair, sun, body)
  const lead = leadSunOf(pair) === sun
  const giant = body.giant && lead
  const { mass, dwarf, life, deadFor } = star
  const age = dwarf ? star.cooled : star.age
  /* The one rotation the body stores is A's: B keeps its own, also once it is the star that shines. */
  const stored = lead && sun === 0
  const { omega, periodS } = rotationNow(dwarf ? Kind.WhiteDwarf : Kind.Star, mass, age, dwarf ? 0 : life, stored ? body.rot : 0, stored ? body.rotAge : 0)
  return { id: sun === 0 ? body.id : body.id ^ COMPANION_SALT, mass, age, life, giant, dwarf, deadFor, omega, periodS, base: dwarf ? WD_BASE_PX : baseOf(pair, sun, body, giant, plated) }
}

export function pairFactsOf(pair: PairDisplay, sun: SunIndex, body: SunBody, plated: boolean): PairFacts {
  return { pair, sun, suns: [sunFactsOf(pair, 0, body, plated), sunFactsOf(pair, 1, body, plated)], plated }
}

/* Both discs at Z0, by which the two are kept apart as on the map. */
export function pairDiscsAt({ suns }: Pick<PairFacts, 'suns'>): PairDiscs {
  const [a, b] = suns
  return { a: a.dwarf ? SMALLEST_DISC_PX : a.base, b: b.base, giant: a.giant || b.giant }
}
