import type { Cradle } from '../../../features/acts/cradle'
import type { Finds } from '../../hands/finds'
import { gasOf } from '../../system/gas'
import type { PlanetFacts, StarFacts } from '../../system/starFacts'
import { isWorthy, waterOf } from '../../rounds/facts'
import type { Told } from '../../rounds/told'
import { noMarks, type Marks, type StarNote } from './chart'
import type { Charted } from './oldLight'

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
  /* The water on the map of that world, null while it is still to come. */
  lakes(slot: number): boolean | null
}

const isAlive = (p: PlanetFacts): boolean => (p.look.life ?? 0) > 0
const waterIn = (p: PlanetFacts, lakes: boolean | null = null): boolean | null => waterOf({ gas: gasOf(p.spec), cls: p.state.cls, moon: -1 }, lakes)

/* Of several worlds: one that has it is enough, and one nobody can tell of leaves it open. */
const anyOf = (all: readonly (boolean | null)[]): boolean | null => all.includes(true) || (all.includes(null) ? null : false)

export const worldsOf = ({ planets }: StarFacts): boolean[] => planets.map((p) => gasOf(p.spec) > 0)

/* A star as an old chart has it; `years` in one of its age. */
export const chartedOf = (facts: StarFacts, years: number): Charted => ({ id: facts.starId, age: (facts.planets[0]?.look.age ?? 0) * years, worlds: worldsOf(facts), water: facts.planets.some((p) => waterIn(p) === true) })

/* What her light reads of a star from afar. */
export const marksFrom = ({ planets }: StarFacts, people: boolean): Marks => ({ ...noMarks(), water: anyOf(planets.map((p) => waterIn(p))), leaf: planets.some(isAlive), people })

/* What is known of a star, as the rounds have it. */
export const toldAt = ({ marks, sure = false }: Pick<StarNote, 'marks' | 'sure'>): Told => {
  const of = (is: boolean): boolean | null => is || (sure ? false : null)
  return { water: marks.water === null ? null : of(marks.water), leaf: of(marks.leaf), house: of(marks.people), more: null }
}

/* Only what she looked at or stood on is told, what she once found there stays found, but a people is there or not as she saw it last. */
function marksOf({ facts, finds, dead, peopled, lakes }: Beheld, before: StarNote | undefined, stood: readonly number[]): Marks {
  const was = before?.marks ?? noMarks()
  /* All was looked at when she left, and it was dry. */
  const dry = before?.sure === true && was.water === false
  const looked = facts.planets.filter(({ slot }) => stood.includes(slot) || finds.scanned(slot, -1))
  const { known, told } = finds
  return {
    water: was.water || anyOf(looked.map((p) => waterIn(p, lakes(p.slot) ?? (dry ? false : null)))),
    leaf: facts.planets.some((p) => p.look.sown !== undefined) || looked.some(isAlive),
    wreck: was.wreck || known || told.size > 0,
    people: looked.length === 0 ? was.people : looked.some((p) => peopled(p.slot)),
    dead,
  }
}

/* `known`: what was written of it before. Of a star whose worlds are others now that holds no longer, nor what others wrote of one she has now seen herself. */
export function noteOf(seen: Beheld, known: StarNote | undefined): StarNote {
  const { cradle, since, turn, facts, finds, year, on } = seen
  const was = known?.cradle?.sysId === cradle.sysId ? known : undefined
  const before = was?.stood ?? []
  const stood = on < 0 || before.includes(on) ? before : [...before, on]
  const sure = facts.planets.every((p) => stood.includes(p.slot) || finds.scanned(p.slot, -1) || !isWorthy(gasOf(p.spec), p.state.cls))
  return { id: cradle.hostId, year, sure, worlds: worldsOf(facts), stood, marks: marksOf(seen, was, stood), cradle: { ...cradle }, since, turn: turn ?? was?.turn ?? null, finds: finds.state }
}
