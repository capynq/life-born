/* The world model's state (design 4): plain numbers, typed arrays and records with a fixed key order, so one export serves the save and the digest. Years of "none" are -1. */

export interface Country {
  id: number
  parent: number
  founded: number
  ended: number
  cause: number
  /* The name root: its own id, or the old country whose culture it revives. */
  root: number
  aggr: number
  open: number
  capital: number
  colour: number
  strength: number
  regions: number
}

export interface City {
  id: number
  region: number
  founded: number
  diedAt: number
  country: number
  purpose: number
  origin: number
  size: number
  peak: number
  eraFounded: number
  eraNow: number
  cause: number
  low: number
  builtOver: number
}

export interface War {
  a: number
  b: number
  kind: number
  start: number
  end: number
  gainedA: number
  gainedB: number
  fellA: number
  fellB: number
}

export interface WorldState {
  seed: number
  civ: number
  ice: number
  /* The tick clock: the last tick's year, ticks run, ticks in this stage entry, the stage grid and the event grid (-1 when off). */
  year: number
  ticks: number
  stageTicks: number
  gridStart: number
  gridStep: number
  gridNext: number
  evStep: number
  evNext: number
  evEnd: number
  era: number
  stage: number
  /* The last script row consumed (empty before the founding) and the rows waiting. */
  row: number[]
  queue: number[][]
  owner: Uint8Array
  culture: Uint8Array
  settled: Uint8Array
  pop: Float64Array
  devast: Float64Array
  city: Uint16Array
  takenAt: Float64Array
  countries: Country[]
  cities: City[]
  wars: War[]
  log: number[][]
  nextCity: number
  peakCities: number
}

/* The variables the world reads from the civ at one tick year. */
export interface CivVars {
  stage: number
  progress: number
  cover: number
  K: number
  T: number
  era: number
  pattern: number
}
