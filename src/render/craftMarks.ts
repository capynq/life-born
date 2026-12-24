import { coverAt, type Cover } from './craftDiscs'
import type { Drawn } from './craftDraw'
import type { ActiveSystem } from './sceneState'
import { TRIP_HOVER_PX } from './sceneTraffic.constants'
import type { CraftLeg, TripCraft } from './trafficTypes'

/* The craft of the last draw and where each stood (LB-141): the steady flow's by lane and number, the launches' by their legs, and the real trips' by their rows, which alone the pointer finds. */

/* A drawn trip: its row, its system, its host star's body id, its place in framebuffer pixels and the trip clock's year it was drawn at. */
export interface TripMark extends Drawn {
  trip: TripCraft
  sysId: number
  host: number
  year: number
}

export interface FlowMark extends Drawn {
  lane: number
  id: number
}

/* A drawn launch: its leg and its system. */
export interface LegMark {
  leg: CraftLeg
  sysId: number
  x: number
  y: number
  len: number
  cover: Cover
}

const legs: LegMark[] = []
const flow: FlowMark[] = []
const trips: TripMark[] = []
let flowCount = 0
let tripCount = 0

export function clearCraftMarks(): void {
  flowCount = 0
  tripCount = 0
  legs.length = 0
}

export function legMark(leg: CraftLeg, sysId: number, x: number, y: number, len: number): void {
  legs.push({ leg, sysId, x, y, len, cover: coverAt(x, y, len) })
}

export const legMarks = (): readonly LegMark[] => legs

export function flowMark(lane: number, id: number): FlowMark {
  const m = (flow[flowCount++] ??= { lane, id, x: 0, y: 0, len: 0, hidden: true })
  m.lane = lane
  m.id = id
  m.hidden = true
  return m
}

export function tripMark(trip: TripCraft, sys: ActiveSystem, year: number): TripMark {
  const m = (trips[tripCount++] ??= { trip, sysId: 0, host: 0, x: 0, y: 0, len: 0, hidden: true, year })
  m.trip = trip
  m.sysId = sys.sysId
  m.host = sys.id
  m.year = year
  m.hidden = true
  return m
}

export function flowMarks(): readonly FlowMark[] {
  return flow.slice(0, flowCount)
}

/* The trips of the last draw, those behind a world too. */
export function allTripMarks(): readonly TripMark[] {
  return trips.slice(0, tripCount)
}

/* The trips the last draw showed. */
export function tripMarks(): readonly TripMark[] {
  return allTripMarks().filter((m) => !m.hidden)
}

/* The drawn trip whose craft is nearest (x, y) in framebuffer pixels, within TRIP_HOVER_PX of it or on its hull; null for none. */
export function tripMarkAt(x: number, y: number): TripMark | null {
  let best: TripMark | null = null
  let bestD = Infinity
  for (const m of tripMarks()) {
    const d = Math.hypot(m.x - x, m.y - y)
    if (d <= Math.max(TRIP_HOVER_PX, m.len / 2) && d < bestD) {
      best = m
      bestD = d
    }
  }
  return best
}
