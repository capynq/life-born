import type { Flight } from './civFlight'
import { STREAK_LIFE_S } from './civTraffic.constants'
import { LEG_S } from './systemTraffic.constants'

/* The system's own leg of a real launch (LB-133 step 6): pure timing. A departure shows for LEG_S wall seconds from its launch, an arrival for the LEG_S before it lands, on the same clocks the galaxy layer flies the ship on: a streak by the seconds since it was first seen (STREAK_LIFE_S in all), a long flight by the world years over the last moving pace. Paused, both stand. */

export interface LegClock {
  /* Seconds the clock has run (CivClock.run). */
  run: number
  /* The world year (CivClock.year). */
  year: number
  /* The last moving years a second (CivClock.pace), 0 before any. */
  pace: number
}

/* How far along the leg, 0 at the world and 1 at the system's edge, or -1 while the leg is not shown. */
export function legU(f: Flight, inbound: boolean, c: LegClock): number {
  if (!f.streak && !(c.pace > 0)) {
    return -1
  }
  const u = inbound
    ? 1 - (f.streak ? STREAK_LIFE_S - (c.run - f.born) : (f.arrive - c.year) / c.pace) / LEG_S
    : (f.streak ? c.run - f.born : (c.year - f.launch) / c.pace) / LEG_S
  if (!(u >= 0 && u < 1)) {
    return -1
  }
  return inbound ? 1 - u : u
}
