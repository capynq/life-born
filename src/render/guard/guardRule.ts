import { hash32 } from '../../sim/rng'
import { WORLD } from '../../systems/world/config'
import { FIRST_GONE_YEARS, SEAT_LIGHTS, SEAT_SHIPS, SIDE_MOST, WRECKS_FALLEN } from './guard.constants'

/* Which warships and wrecks are round a world (LB-143, step 7), from the wars the sim holds. */

export interface GuardShip {
  civ: number
  hue: number
  side: number
  /* It attacks this world, and is not its guard. */
  foe: boolean
  k: number
  /* The seconds of the stations' clock at which it came and left; -Infinity and Infinity for one that was there from the first and stays. */
  came: number
  left: number
}

export interface WreckField {
  civ: number
  hue: number
  side: number
  foe: boolean
  most: number
  /* The world year its war ended, and the clock at which the page saw it. */
  year: number
  came: number
}

export interface GuardSite {
  slot: number
  ships: readonly GuardShip[]
  wrecks: readonly WreckField[]
}

const UNIT = 1 / 4294967296

export function seatShips(lights: number): number {
  const more = Math.floor(Math.log2(Math.max(1, lights / SEAT_LIGHTS)))
  return Math.min(SEAT_SHIPS[1], SEAT_SHIPS[0] + more)
}

/* The attackers at a world joined to `crossings` stars of the other side; its own side has as many, and two at least. */
export const frontFoes = (crossings: number): number => Math.min(SIDE_MOST, Math.max(0, crossings))
export const frontOwn = (crossings: number): number => (crossings > 0 ? Math.max(2, frontFoes(crossings)) : 0)

/* Each side's ships over a home world with this many wars on it. */
export const homeWarShips = (wars: number): number => (wars > 0 ? Math.min(SIDE_MOST, 1 + wars) : 0)

export function fallenWrecks(peak: number): number {
  const [least, most] = WRECKS_FALLEN
  return Math.min(most, least + Math.floor(Math.log2(Math.max(1, peak))))
}

/* The years the `k`th of `most` wrecks lasts: spread evenly by powers from FIRST_GONE_YEARS to the age ruins go at. */
export function wreckLife(seed: number, k: number, most: number): number {
  const at = (k + hash32(seed, k) * UNIT) / most
  return FIRST_GONE_YEARS * Math.pow(WORLD.ruinFadeYears / FIRST_GONE_YEARS, at)
}

/* What a side's wrecks at one place are laid from. */
export const fieldSeed = (place: number, w: Pick<WreckField, 'civ' | 'side'>): number => hash32(hash32(place, w.civ), w.side)

/* Whether any wreck of a field is left: its last one lasts longest. */
export const anyLeft = (place: number, w: WreckField, year: number): boolean => w.most > 0 && year - w.year < wreckLife(fieldSeed(place, w), w.most - 1, w.most)

/* How much of its life a wreck has behind it, 1 when it is gone. */
export const wreckAge = (life: number, years: number): number => Math.min(1, Math.max(0, years) / life)
