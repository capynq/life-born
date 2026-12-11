import { LAUNCH_LOG } from '../systems/civ/config'
import { SHORT_FLIGHT_S, STREAK_LIFE_S } from './civTraffic.constants'

/* A ship's flight (LB-133 step 2): the pure part. Its place on its path is its real one, (year - launch) / (arrive - launch) on the world clock. A flight that would show for under SHORT_FLIGHT_S of wall time at the commanded rate is a streak instead (latched when the row is first seen, so a changing clock never flips a flight's form): it shows for STREAK_LIFE_S and is never ahead of its real place. */

export interface Flight {
  civ: number
  from: number
  to: number
  launch: number
  arrive: number
  probe: boolean
  born: number
  streak: boolean
}

/* Whether a flight of this many world years is a streak at this many years a second. A stopped or unknown clock is never a streak, so a paused ship stands where it is. */
export function isStreak(span: number, yearsPerSecond: number): boolean {
  return yearsPerSecond > 0 && span / yearsPerSecond < SHORT_FLIGHT_S
}

/* Whether a launch this many world years old, seen for the first time, is older than the sim's recent-launch log keeps. */
export function isStale(age: number): boolean {
  return age > LAUNCH_LOG.windowYears
}

/* How far along its path a flight is drawn, 0 to 1. */
export function flightProgress(f: Flight, year: number, at: number): number {
  const span = Math.max(1, f.arrive - f.launch)
  const real = Math.min(1, Math.max(0, (year - f.launch) / span))
  return f.streak ? Math.min(real, (at - f.born) / STREAK_LIFE_S) : real
}

/* Drops flights until at most `max` remain, the latest arrivals first. */
export function evictLatest(flights: Map<string, Flight>, max: number): void {
  if (flights.size <= max) {
    return
  }
  const order = [...flights].sort((p, q) => q[1].arrive - p[1].arrive || (p[0] < q[0] ? -1 : 1))
  const excess = flights.size - max
  for (let k = 0; k < excess; k++) {
    flights.delete(order[k][0])
  }
}
