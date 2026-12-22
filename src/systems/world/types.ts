import type { WorldCache } from './cache'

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
  /* FORM: plain, a named union (its second name root in `partner`) or the world government. */
  form: number
  partner: number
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
  /* The region last taken and the year it changed hands (-1 for none yet): where the fighting is now. */
  push: number
  pushAt: number
  /* The front region the war is fought over now (-1 none): set when the war starts and after each pass that took it, and the first region its next pass tries to take. Absent in a world saved before it existed (read as -1; the next pass sets it). */
  fought?: number
  /* The country that opened the war (a or b): the more aggressive side at the start, or the rebel of a civil war; the other is the defender. Both sides push along the front once it is on. Absent in an older save (set on import from the countries' aggression). */
  attacker?: number
}

/* A plague or famine running on the ground (design 4.8): its kind, the years it runs, where it began and whether the civ's cover hit has been met. */
export interface Blight {
  kind: number
  start: number
  end: number
  origin: number
  met: number
}

/* One look-back picture (design 7): the year, why it was taken (SNAP), the era and stage, the tick count and the packed picture (owners, marks, towns and ruins) as base-85 text (snapshot.ts). */
export interface Snapshot {
  year: number
  kind: number
  era: number
  stage: number
  ticks: number
  data: string
  /* The land key text the picture was taken on (a game world's; a bare model run has none). */
  land?: string
}

export interface Snapshots {
  era: Snapshot[]
  keys: Snapshot[]
  every: number
  lastKey: number
}

export interface WorldState {
  seed: number
  civ: number
  ice: number
  /* The land key text the world stands on, set by the game (features/worlds) and kept by every land swap; a bare model run has none. */
  landKey?: string
  /* The tick clock: the last tick's year, ticks run, ticks in this stage entry, the stage grid and the event grid (-1 when off). */
  year: number
  /* The year the wars have been moved up to: the last tick, or the war tick between two (tick.ts). Absent in a world saved before war ticks existed (read as `year`). */
  warAt?: number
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
  /* Per region: the union member it came from (NONE when it is its owner's own), the year it joined by union, the year plague reached it, and the years famine struck it and its fields recovered (-1 for none). */
  member: Uint8Array
  joinedAt: Float64Array
  sickAt: Float64Array
  hungerAt: Float64Array
  fedAt: Float64Array
  countries: Country[]
  /* The rows of the page's country table (looks.ts), set once the world was cut down to its log and pictures and its countries went. */
  looks?: number[][]
  cities: City[]
  wars: War[]
  log: number[][]
  blights: Blight[]
  snaps: Snapshots
  /* The year of the last Fall, -1 for none. */
  fallAt: number
  nextCity: number
  peakCities: number
  /* Derived memos (cache.ts): a non-enumerable field, outside the export, the save and the digest. */
  readonly cache: WorldCache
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
