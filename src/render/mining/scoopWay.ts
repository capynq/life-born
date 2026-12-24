import { hash32 } from '../../sim/rng'
import { RING_TILT } from '../../surface/homeRing.constants'
import { smoothstep } from '../flight'
import type { Vec } from '../stations/stationOrbit'
import { DEPOT_PERIOD, DEPOT_REACH, DEPOT_ROLL, DOWN_BY, LINGER, ROUND_S, SKIM, STAY, UP_FROM } from './mining.constants'

/* Where a giant's tank station and its ships are (LB-143), in the giant's radii as stationOrbit.ts has them: x to the right, y down, z toward the viewer. All of it comes from the seed and the clock, so it is the same after a reload. */

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296
const FLAT = Math.cos(RING_TILT)
const DEEP = Math.sin(RING_TILT)

/* The farthest above or below its giant's middle the station's own middle comes. */
export const DEPOT_RISE = DEPOT_REACH * Math.hypot(Math.sin(DEPOT_ROLL), FLAT * Math.cos(DEPOT_ROLL))
/* And the farthest to its right or left. */
export const DEPOT_SIDE = DEPOT_REACH * Math.hypot(Math.cos(DEPOT_ROLL), FLAT * Math.sin(DEPOT_ROLL))

/* At second 0 it is on the near half of its orbit. The miners' clock counts from 0 at the page's start and is held there under reduced motion, so one that stands from the first is never behind its giant. */
export const depotTurn = (seed: number, clock: number): number => TAU * (clock / DEPOT_PERIOD + (1 + hash32(seed, 21) * UNIT) / 2)

/* The place at angle `a` of the one orbit of a giant's works, `reach` from its middle. */
export function placeAt(seed: number, a: number, reach: number, out: Vec): Vec {
  const roll = (hash32(seed, 22) & 1) === 0 ? DEPOT_ROLL : -DEPOT_ROLL
  const x = Math.cos(a) * reach
  const y = -Math.sin(a) * reach * FLAT
  out.x = x * Math.cos(roll) - y * Math.sin(roll)
  out.y = x * Math.sin(roll) + y * Math.cos(roll)
  out.z = Math.sin(a) * reach * DEEP
  return out
}

/* How far ship `k` of `ships` is on its flight, 0 to 1; 0 while it lies at the dock. */
export function flightOf(seed: number, clock: number, k: number, ships: number): number {
  const round = clock / ROUND_S + k / ships + hash32(seed, 23) * UNIT
  return Math.max(0, (round - Math.floor(round) - STAY) / (1 - STAY))
}

/* How high a ship flies at `v` of its flight, and how far round it is ahead of its station: lower is faster, so it laps the station once and meets it again. */
export const heightAt = (v: number): number => SKIM + (DEPOT_REACH - SKIM) * (1 - smoothstep(v / DOWN_BY) + smoothstep((v - UP_FROM) / (1 - UP_FROM)))
export const aheadAt = (v: number): number => TAU * v - LINGER * Math.sin(TAU * v)
