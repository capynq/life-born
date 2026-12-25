import { isGiant } from '../../../systems'
import type { PlanetClass } from '../../../systems/types'
import type { Cradle } from '../../../features/acts/cradle'
import type { Finds } from '../../hands/finds'
import type { StarFacts } from '../../system/starFacts'
import { noMarks, type Marks, type StarNote } from './chart'
import type { Charted } from './oldLight'

const WET: ReadonlySet<PlanetClass> = new Set(['ocean', 'temperate'])

/* A star while she is there. */
export interface Beheld {
  cradle: Cradle
  since: number
  /* Null until that world's surface is there. */
  turn: number | null
  facts: StarFacts
  finds: Finds
  dead: boolean
  year: number
  /* The planet she stands on, by its slot, or -1. */
  on: number
  peopled(slot: number): boolean
}

export const worldsOf = ({ planets }: StarFacts): boolean[] => planets.map((p) => isGiant(p.spec))

/* A star as an old chart has it; `years` in one of its age. */
export const chartedOf = (facts: StarFacts, years: number): Charted => ({ id: facts.starId, age: (facts.planets[0]?.look.age ?? 0) * years, worlds: worldsOf(facts), water: facts.planets.some((p) => WET.has(p.state.cls)) })

/* Only what she looked at or stood on is told, and a people only where she stood; what she once found there stays found, but a people is there or not as she saw it last. */
function marksOf({ facts, finds, dead, peopled }: Beheld, was: Marks, stood: readonly number[]): Marks {
  const looked = facts.planets.filter(({ slot }) => stood.includes(slot) || finds.scanned(slot, -1))
  const walked = facts.planets.filter(({ slot }) => stood.includes(slot))
  const { known, told } = finds
  return {
    water: was.water || looked.some((p) => WET.has(p.state.cls)),
    leaf: facts.planets.some((p) => p.look.sown !== undefined) || looked.some((p) => (p.look.life ?? 0) > 0),
    wreck: was.wreck || known || told.size > 0,
    people: walked.length === 0 ? was.people : walked.some((p) => peopled(p.slot)),
    dead,
  }
}

/* `known`: what was written of it before. Of a star whose worlds are others now that holds no longer, nor what others wrote of one she has now seen herself. */
export function noteOf(seen: Beheld, known: StarNote | undefined): StarNote {
  const { cradle, since, turn, facts, finds, year, on } = seen
  const was = known?.cradle?.sysId === cradle.sysId ? known : undefined
  const before = was?.stood ?? []
  const stood = on < 0 || before.includes(on) ? before : [...before, on]
  return { id: cradle.hostId, year, worlds: worldsOf(facts), stood, marks: marksOf(seen, was?.marks ?? noMarks(), stood), cradle: { ...cradle }, since, turn: turn ?? was?.turn ?? null, finds: finds.state }
}
