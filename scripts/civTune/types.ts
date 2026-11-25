/* The recorded universe a civ replay runs on (scripts/civTune/record.ts writes it, one JSON file per seed). Times are epoch seconds; positions are the sim's physical map units. */

export interface LightRow {
  sys: number
  /* Host body id when first and last seen open. */
  bodyFirst: number
  bodyLast: number
  first: number
  last: number
  /* First time the record was seen on a white dwarf, or -1. */
  dwarf: number
  keyFirst: number
  keyLast: number
  xFirst: number
  yFirst: number
  xLast: number
  yLast: number
  /* Position and galaxy key at each reference mark the light was open at: mark -> [x, y, key]. */
  at: Record<string, [number, number, number]>
  /* A11 inputs at first sight: belts, ringed giants, icy moons (moons of present worlds beyond the frost line), Z / Zsun, mass in suns. */
  belts: number
  giants: number
  icy: number
  z: number
  mass: number
}

export interface Snap {
  t: number
  size: number
  lowX: number
  lowY: number
  /* Live record key -> [centre x, centre y, open lights, stars, big (1 or 0)]. */
  galaxies: Record<string, [number, number, number, number, number]>
}

export interface Merge {
  t: number
  from: number
  to: number
}

export interface MindsRow {
  sys: number
  slot: number
  t: number
  mode: number
}

export interface FallRow {
  sys: number
  slot: number
  t: number
  from: number
  to: number
  cause: number
}

export interface CivRecording {
  seed: number
  offset: number
  start: number
  end: number
  every: number
  refs: number[]
  lights: LightRow[]
  snaps: Snap[]
  merges: Merge[]
  minds: MindsRow[]
  falls: FallRow[]
  hash: string
}
