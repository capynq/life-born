import { MAX_STEP_S } from './sceneTraffic.constants'

/* Each traffic lane's place along its trips, carried from draw to draw (LB-133 step 6): a craft's screen speed is fixed while its lane's length moves with the zoom and the orbits, so its place cannot be a function of the clock alone without jumping. A lane's phase moves by the flow seconds since its last draw times its trips a second; it stands while the flow clock stands, and a backwards or long jump of the clock (a load, a stall) moves nothing. Phase counts trips since the lane was first drawn (never wrapped), so a trip's parity (out or back) and its number survive: the handover to real trips (trafficHandover.ts) compares trip numbers. */

interface Slot {
  phase: number
  flow: number
  seen: number
}

const slots = new Map<number, Slot>()
let draws = 0
const KEEP_DRAWS = 120
const PRUNE_OVER = 512

/* The lane's phase at flow second `flow`, moving `rate` trips a second; `start` places a lane first seen. */
export function lanePhase(key: number, flow: number, rate: number, start: number): number {
  let s = slots.get(key)
  if (s === undefined) {
    s = { phase: start - 2 * Math.floor(start / 2), flow, seen: draws }
    slots.set(key, s)
  }
  const d = flow - s.flow
  if (d > 0 && d <= MAX_STEP_S && rate > 0) {
    s.phase += d * rate
  }
  s.flow = flow
  s.seen = draws
  return s.phase
}

/* One draw of the system view's traffic is over: lanes not drawn for KEEP_DRAWS draws are let go once there are many. */
export function phaseDrawn(): void {
  draws++
  if (slots.size <= PRUNE_OVER) {
    return
  }
  for (const [key, s] of slots) {
    if (draws - s.seen > KEEP_DRAWS) {
      slots.delete(key)
    }
  }
}
