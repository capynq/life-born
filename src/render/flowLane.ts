import { ART_SCALE } from '../config'
import { hash32 } from '../sim/rng'
import { craftLane, turnedOf, type CraftLane } from './craftLane'
import { smoothstep } from './flight'
import type { ActiveSystem, SceneState } from './sceneState'
import { GAP_PX, JITTER, MIN_SPEED_PX, MOST_LEVELS, SIZE_VARIES } from './sceneTraffic.constants'
import { shipPx, speedGain } from './ships/shipSize'
import { PURPOSE } from './ships/ships.constants'
import type { CivScene } from './territoryScene'
import { flowDrawn, handover, type Handover } from './trafficHandover'
import { LANE, type Lane } from './trafficLanes'
import { lanePhase } from './trafficPhase'
import { rungOffset } from './worldTraffic'

/* The steady flow of one lane (LB-133 step 6): how many craft it carries and what each is and does now. A craft's place comes from (system, lane, craft) and what it is from the trip it is on, never Math.random. */

const UNIT = 1 / 4294967296
export const RUNGS = 1 << MOST_LEVELS

export interface FlowLane {
  lane: CraftLane
  l: Lane
  salt: number
  phase: number
  h: Handover
}

/* One craft of the flow. */
export interface Flight {
  id: number
  own: number
  /* The number of the trip it is on, how far along that it is and its place from A to B. */
  number: number
  done: number
  u: number
  back: boolean
  /* Whether the flow draws it on this trip (trafficHandover.ts). */
  drawn: boolean
}

export const newFlight = (): Flight => ({ id: 0, own: 0, number: 0, done: 0, u: 0, back: false, drawn: false })

/* The screen speed of a lane's craft in framebuffer pixels a second on the map: its kind's, or its real trip's when that is slower (a slow clock), never under MIN_SPEED_PX. */
function speedOf(civ: CivScene, l: Lane, len: number): number {
  const real = civ.craftPace > 0 ? (len * ART_SCALE * civ.craftPace) / l.years : Infinity
  return Math.max(MIN_SPEED_PX, Math.min(l.speedPx, real)) / ART_SCALE
}

/* A lane as it stands in this draw; asked for twice in a draw it is the same. */
export function flowLane(state: SceneState, sys: ActiveSystem, l: Lane, civ: CivScene, zoom: number, t: number): FlowLane {
  const lane = craftLane(state, sys, l, zoom, t)
  const { len } = lane.lay
  const salt = hash32(sys.sysId * 97 + l.kind * 8 + Math.max(0, l.moon), l.from.index * 8 + (l.to?.index ?? 0))
  const phase = lanePhase(lane.key, civ.swarmSpin, (speedOf(civ, l, len) * speedGain(zoom)) / len, salt * UNIT * 2)
  const h = handover(lane.key, l.years, civ.tripPace, civ.tripLive && civ.tripSys === sys.sysId, civ.tripYear, phase)
  return { lane, l, salt, phase, h }
}

/* The share of its size a craft of rung `i` has on its lane: the first is always there, each level after it grows in as the lane gains room for it. */
export function rungShare(f: FlowLane, i: number): number {
  return i === 0 ? 1 : smoothstep(f.lane.lay.len / (GAP_PX * f.l.count * 2 ** (31 - Math.clz32(i))) - 1)
}

/* The craft of rung `i` beside the lane's `k`th, into `out`. */
export function flightOf(f: FlowLane, k: number, i: number, out: Flight): Flight {
  const { l } = f
  out.id = k * RUNGS + i
  out.own = hash32(f.salt, out.id)
  const gap = i === 0 ? 1 : 1 / 2 ** (32 - Math.clz32(i))
  const lag = ((l.both ? 2 : 1) * (k + rungOffset(i, RUNGS) + JITTER * gap * out.own * UNIT)) / l.count
  const trip = f.phase - lag
  out.drawn = flowDrawn(f.h, trip, lag)
  out.number = Math.floor(trip)
  out.done = trip - out.number
  out.back = (l.both && (out.number & 1) !== 0) !== turnedOf(l)
  out.u = out.back ? 1 - trip + out.number : trip - out.number
  return out
}

/* The draw of a craft's trip, which says what flies it and how long that is. */
export const rollOf = (own: number, number: number): number => hash32(own, number)

/* What flies a trip of a lane by its roll: builders with a freighter of parts among them; to a moon mostly shuttles; between worlds freighters and miners, and liners once a people reaches every world. */
export function purposeOf(lane: number, hops: number, roll: number): number {
  const r = roll % 10
  if (lane === LANE.shuttle) {
    return PURPOSE.shuttle
  }
  if (lane === LANE.builders) {
    return r < 3 ? PURPOSE.freighter : PURPOSE.builder
  }
  if (lane === LANE.moon) {
    return r < 5 ? PURPOSE.shuttle : r < 8 ? PURPOSE.freighter : PURPOSE.miner
  }
  return hops >= 2 && r < 3 ? PURPOSE.liner : r < 5 ? PURPOSE.miner : PURPOSE.freighter
}

/* A ship's drawn length, varied by its `roll`. */
export const variedPx = (purpose: number, zoom: number, roll: number): number => shipPx(purpose, zoom) * (1 + SIZE_VARIES * (2 * hash32(roll, 1) * UNIT - 1))
