import { DEMOTE_S, PROMOTE_S } from './sceneTraffic.constants'

/* The handover between the steady flow and the real trips, lane by lane (LB-133 step 6, design 3.1): a lane of the watched system whose one trip lasts at least PROMOTE_S wall seconds at the clock's pace is drawn from the worker's trip rows, one craft a row; a lane quicker than that (or any lane of a system with no rows) keeps the steady flow. The switch never pops: at the switch the flow's craft finish the trip they are on and are not sent again, and only rows that leave after the switch are drawn (on the way back, rows that left while the rows had the lane fly on to their end and the flow sends only trips that start after it), so every craft appears and vanishes at a body. A lane goes back to the flow only under DEMOTE_S, so a clock near the line does not flicker. */

export interface Handover {
  real: boolean
  /* The rows drawn are those that leave in [rowsFrom, rowsTo): from the last switch to the rows (-Infinity for a lane first seen on the rows' side) to the switch back (Infinity while the rows have it). */
  rowsFrom: number
  rowsTo: number
  /* The flow's phase (trips, trafficPhase.ts) at the last switch; -Infinity when the lane has never switched. */
  cutPhase: number
  seen: number
}

const lanes = new Map<number, Handover>()
let draws = 0
const KEEP_DRAWS = 120
const PRUNE_OVER = 512

/* One lane of one system, the same for the flow's lane and the rows on it: a hop by its two worlds (either way), a moon hop by the world and the moon, the shuttles by their world, the builders by the world they leave. */
export function laneKey(sysId: number, kind: number, a: number, b: number): number {
  return ((sysId * 4 + kind) * 64 + (a + 1)) * 64 + (b + 1)
}

/* The lane's state this draw. `years` is one trip's length, `pace` the clock's last moving years a second, `live` whether the worker's rows are for this system now, `year` the trip clock's world year and `phase` the flow lane's phase (NaN for a lane the flow does not draw). A lane first seen starts on the side its pace asks for, with no cut, except a lane only rows fly (no flow lane: the page's lanes are fewer than the worker's), whose rows are drawn from that draw's year on, so a table that arrives mid-trip never pops a craft in mid-lane. A lane already set this draw is returned as it is. */
export function handover(key: number, years: number, pace: number, live: boolean, year: number, phase: number): Handover {
  let h = lanes.get(key)
  if (h !== undefined && h.seen === draws) {
    return h
  }
  const want = live && pace > 0 && years / pace >= (h?.real === true ? DEMOTE_S : PROMOTE_S)
  if (h === undefined) {
    h = { real: want, rowsFrom: !want ? Infinity : Number.isNaN(phase) ? year : -Infinity, rowsTo: Infinity, cutPhase: -Infinity, seen: draws }
    lanes.set(key, h)
  } else if (h.real !== want) {
    h.real = want
    h.rowsFrom = want ? year : h.rowsFrom
    h.rowsTo = want ? Infinity : year
    h.cutPhase = Number.isNaN(phase) ? -Infinity : phase
  }
  h.seen = draws
  return h
}

/* Whether the flow draws its craft on trip `trip` (lane phase minus the craft's lag): every trip of a flow lane after its last cut, and on a real lane only the trip each craft was on at the cut. */
export function flowDrawn(h: Handover, trip: number, lag: number): boolean {
  const n = Math.floor(trip)
  const cut = Math.floor(h.cutPhase - lag)
  return h.real ? n <= cut : n > cut
}

/* Whether a row that left at `depart` is drawn: on a real lane the rows that left since the switch to them, on a flow lane those that left while the rows had it (still on their way). */
export function rowDrawn(h: Handover, depart: number): boolean {
  return depart >= h.rowsFrom && depart < h.rowsTo
}

/* One draw of the system view's traffic is over: lanes not drawn for KEEP_DRAWS draws are let go once there are many. */
export function handoverDrawn(): void {
  draws++
  if (lanes.size <= PRUNE_OVER) {
    return
  }
  for (const [key, h] of lanes) {
    if (draws - h.seen > KEEP_DRAWS) {
      lanes.delete(key)
    }
  }
}

/* Forgets every lane (a new universe; tests). */
export function clearHandover(): void {
  lanes.clear()
}
