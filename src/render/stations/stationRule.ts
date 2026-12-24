import { STAGE, SWARM } from '../../systems/civ/config'
import { CITY_PEAK, FERRIES, FERRIES_WEALTH, PORT_PEAK, RING_STAGES, SPACE_AGE_YEARS, STATE, STATION } from './stations.constants'

/* Which stations a people has over its seat (LB-143), from what the sim holds of it. */
export interface StationFacts {
  /* STAGE of the people. */
  stage: number
  /* The years it has been in its stage, for the space age, and since it began, for the works of a people with no home ring of its own (a breakaway). */
  years: number
  age: number
  /* 0 to 1. */
  wealth: number
  /* Its home ring, 0 to 1. */
  ring: number
  native: boolean
  ice: boolean
  dark: boolean
  /* The most lights it held, and whether it reached the stars: what its ending keeps. */
  peak: number
  leapt: boolean
}

export interface StationLook {
  /* Whole part STATION, the rest how far it is toward the next. */
  grown: number
  state: number
  /* How many ferries fly to it; the last by its fraction. */
  ferries: number
}

const NONE: readonly StationLook[] = []
const LAST = 4.999

const within = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

export const stageOf = (look: StationLook): number => Math.min(STATION.city, Math.floor(look.grown))

/* Only from what never falls in a stage, its years and its ring, so that no station shrinks over a living people: the lit share of its globe dips with every war and plague, and wealth swings. */
function grownOf(f: StationFacts): number {
  if (f.stage === STAGE.spacefaring) {
    return within(STATION.wheel * (1 - Math.exp(-Math.max(0, f.years) / SPACE_AGE_YEARS)), STATION.hut, STATION.wheel - 0.001)
  }
  const works = f.native ? f.ring : f.age / (SWARM.ringMyr * 1e6)
  return within(STATION.wheel + RING_STAGES * within(works, 0, 1), STATION.wheel, LAST)
}

const flown = (grown: number, wealth: number): number => 1 + (FERRIES[Math.min(STATION.city, Math.floor(grown))] - 1) * within(wealth / FERRIES_WEALTH, 0, 1)

/* The largest first; from the stars on, the one before it still flies beside it. A people under the ice has none until it leaves its world. */
export function stationsOf(f: StationFacts): readonly StationLook[] {
  if (f.stage === STAGE.ended) {
    if (!f.leapt) {
      return NONE
    }
    const grown = f.peak >= CITY_PEAK ? STATION.city : f.peak >= PORT_PEAK ? STATION.port : STATION.wheel
    return [{ grown, state: STATE.broken, ferries: 0 }, { grown: grown - 1, state: STATE.broken, ferries: 0 }]
  }
  if (f.stage < STAGE.spacefaring || (f.ice && f.stage === STAGE.spacefaring)) {
    return NONE
  }
  const grown = grownOf(f)
  const state = f.dark ? STATE.dark : STATE.live
  const look = (size: number): StationLook => ({ grown: size, state, ferries: f.dark ? 0 : flown(size, f.wealth) })
  return f.stage === STAGE.spacefaring ? [look(grown)] : [look(grown), look(grown - 1)]
}
