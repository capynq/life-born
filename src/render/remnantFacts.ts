import { Kind } from '../sim/bodies'
import { nsDeathPeriod, rotationNow } from '../systems/spin'
import type { HoleSource } from './remnantBook'
import type { NeutronFacts } from './remnantLook'
import { FEED_FROM } from './remnant.constants'

const BEAM_SPAN_DEX = 0.7
const HOLE_AT_CAP = 2

/* How strongly a pulsar beams: full until its period nears the death line, then thinning to nothing at it. */
export function beamStrength(mass: number, periodS: number): number {
  const death = nsDeathPeriod(mass)
  return periodS < death ? Math.min(1, Math.log10(death / periodS) / BEAM_SPAN_DEX) : 0
}

export interface NeutronColumns {
  mass?: ArrayLike<number>
  age?: ArrayLike<number>
  rot?: ArrayLike<number>
  rotAge?: ArrayLike<number>
  progenitor?: ArrayLike<number>
}

/* A young pulsar of no known past: what a picture without spin columns (a lab, a legend) shows. */
const UNKNOWN: NeutronFacts = { mass: 0, age: 30, progenitor: 0, pulsar: true, beam: 1, periodS: 0.2, sense: 1 }

/* The neutron star at an index of a frame or a drawn view, as the look rules read it: its rotation now from the stored reference and age. */
export function neutronFactsOf(c: NeutronColumns, i: number): NeutronFacts {
  if (c.mass === undefined || c.age === undefined || c.rot === undefined || c.rotAge === undefined) {
    return UNKNOWN
  }
  const mass = c.mass[i]
  const { omega, periodS, pulsar } = rotationNow(Kind.NeutronStar, mass, c.age[i], 0, c.rot[i], c.rotAge[i])
  return { mass, age: c.age[i], progenitor: c.progenitor?.[i] ?? 0, pulsar, beam: pulsar ? beamStrength(mass, periodS) : 0, periodS, sense: omega < 0 ? -1 : 1 }
}

export interface HoleColumns {
  feed?: ArrayLike<number>
  holeJet?: ArrayLike<number>
  holeState?: ArrayLike<number>
}

/* The hole at an index: how it feeds, whether a jet is due, and whether it blows a wind, as a galaxy's full-grown hole does while it eats. */
export function holeFactsOf(c: HoleColumns, i: number, axis: number): HoleSource {
  const lambda = c.feed?.[i] ?? 0
  return { lambda, jet: c.holeJet?.[i] === 1, wind: c.holeState?.[i] === HOLE_AT_CAP && Math.abs(lambda) >= FEED_FROM, axis }
}
