import { YEARS_PER_GAME_SECOND } from './systems/star'

export const DECADE_YEARS_PER_SECOND: readonly number[] = [1, 10, 100, 1_000, 10_000, 100_000]
export const MULTIPLIER_STOPS: readonly number[] = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64]

export type BandId = 'orbits' | 'peoples' | 'stars' | 'galaxies'

export interface Band {
  id: BandId
  name: string
  /* What visibly moves at these rates, for the band's tooltip. */
  moves: string
  /* The first and last stop index of the band, and the stop a band jump lands on. */
  first: number
  last: number
  anchor: number
}

/* The stops below the cosmic ones, in years a second, by band: months to years (orbits), tens to hundreds of years (a people's home ages), thousands of years (peoples spreading between stars). Neighbours differ by 2 to 2.5; the step from 250 kyr to 0.25x (694 kyr) is 2.8. The six old decade stops are all kept. */
const SLOW_STOPS: readonly (readonly [BandId, readonly number[]])[] = [
  ['orbits', [0.25, 0.5, 1, 2, 5]],
  ['peoples', [10, 25, 50, 100, 250, 500]],
  ['stars', [1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000]],
]

const BAND_TEXT: Readonly<Record<BandId, { name: string; moves: string; anchorYears: number }>> = {
  orbits: { name: 'Orbits', moves: 'planets and moons go round', anchorYears: 1 },
  peoples: { name: 'Peoples', moves: 'a people farms, builds and leaves home', anchorYears: 100 },
  stars: { name: 'Stars', moves: 'peoples spread from star to star', anchorYears: 10_000 },
  galaxies: { name: 'Galaxies', moves: 'stars live and die, galaxies form and merge', anchorYears: 0 },
}

const SLOW_YEARS: readonly number[] = SLOW_STOPS.flatMap(([, years]) => years)

/* One stop is one rate in game-s of the world clock per wall second (1 = 2.78 Myr/s). The 19 stops below 0.25 run from 3 months to 250 kyr a second; the nine above are the old multipliers, unchanged, so every old saved speed is still a stop. */
export const SPEED_LADDER: readonly number[] = [...SLOW_YEARS.map((years) => years / YEARS_PER_GAME_SECOND), ...MULTIPLIER_STOPS]
export const MIN_SPEED = SPEED_LADDER[0]
export const MAX_SPEED = SPEED_LADDER[SPEED_LADDER.length - 1]
export const DEFAULT_SPEED = 1
export const CARRIER_SPEED = MULTIPLIER_STOPS[0]

/* The nominal years a second of each stop: exact for the slow stops, the multiplier times 2.78 Myr above. */
export const STOP_YEARS: readonly number[] = [...SLOW_YEARS, ...MULTIPLIER_STOPS.map((rate) => rate * YEARS_PER_GAME_SECOND)]

function bandsOf(): Band[] {
  const out: Band[] = []
  let first = 0
  for (const [id, years] of SLOW_STOPS) {
    const { name, moves, anchorYears } = BAND_TEXT[id]
    out.push({ id, name, moves, first, last: first + years.length - 1, anchor: first + years.indexOf(anchorYears) })
    first += years.length
  }
  const { name, moves } = BAND_TEXT.galaxies
  out.push({ id: 'galaxies', name, moves, first, last: SPEED_LADDER.length - 1, anchor: SPEED_LADDER.indexOf(DEFAULT_SPEED) })
  return out
}

export const BANDS: readonly Band[] = bandsOf()

export function yearsPerSecondOf(rate: number): number {
  return rate * YEARS_PER_GAME_SECOND
}

/* The index of the stop at exactly this many years a second; -1 when none is. */
export function stopOfYears(years: number): number {
  return STOP_YEARS.findIndex((y) => Math.abs(y - years) <= y * 1e-9)
}

export function bandOfIndex(index: number): Band {
  return BANDS.find((band) => index >= band.first && index <= band.last) ?? BANDS[BANDS.length - 1]
}

/* Distance ties go to the slower rung: strict comparison keeps the first (lowest) match. */
export function snapToRung(value: number): number {
  let best = SPEED_LADDER[0]
  for (const rung of SPEED_LADDER) {
    if (Math.abs(rung - value) < Math.abs(best - value)) {
      best = rung
    }
  }
  return best
}

export function rungOf(rate: number): number {
  return SPEED_LADDER.indexOf(snapToRung(rate))
}

/* The anchor of the next band up (+1) or down (-1) from the stop at `rate`; the stop itself at either end. */
export function bandJump(rate: number, direction: 1 | -1): number {
  const next = BANDS[BANDS.indexOf(bandOfIndex(rungOf(rate))) + direction]
  return next === undefined ? snapToRung(rate) : SPEED_LADDER[next.anchor]
}

export interface WireRate {
  speed: number
  scale: number
}

/* What the worker is told for a rate: its rate is speed x scale. From 0.25 up the speed is the rate and the scale 1, as ever; below it the speed stays at 0.25 and the scale carries the rest, so stepping down from 0.25x never overshoots while the worker eases the scale. */
export function wireOf(rate: number): WireRate {
  return rate >= CARRIER_SPEED ? { speed: rate, scale: 1 } : { speed: CARRIER_SPEED, scale: rate / CARRIER_SPEED }
}
