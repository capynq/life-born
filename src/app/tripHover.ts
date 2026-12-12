import { TRIP_HOLD_PX, TRIP_HOLD_S, TRIP_HOVER_PX } from '../render/sceneTraffic.constants'
import { tripMarkAt, tripMarks, type TripMark } from '../render/sceneTrips'
import type { WorldLookup } from './worldLookup'
import { tripTipOf, type TripNames } from './tripTip'

/* The hover of a real trip's craft in the system view (LB-133 sysTrips): the drawn craft nearest the pointer (framebuffer pixels) within TRIP_HOVER_PX, and its row in words, with its worlds and moons named as the system's own hover names them. A craft flies out from under a still pointer within a second at a slow clock, so a caught craft keeps its words for TRIP_HOLD_S while the pointer stays put. A world, a moon, a comet or a star under the pointer wins (`yieldTo`) unless a craft is already held. Null when no craft is under the pointer. */

const held = { id: -1, x: 0, y: 0, at: 0 }

function heldMark(x: number, y: number, at: number): TripMark | null {
  if (held.id < 0 || at - held.at > TRIP_HOLD_S || Math.hypot(x - held.x, y - held.y) > TRIP_HOLD_PX) {
    held.id = -1
    return null
  }
  return tripMarks().find((m) => m.trip.id === held.id) ?? null
}

export function tripHoverAt(x: number, y: number, at: number, lookup: Pick<WorldLookup, 'hostSpecOf'>, yieldTo: boolean): { mark: TripMark; text: string } | null {
  let mark = yieldTo ? null : tripMarkAt(x, y, TRIP_HOVER_PX)
  if (mark !== null && mark.trip.id !== held.id) {
    Object.assign(held, { id: mark.trip.id, x, y, at })
  } else {
    mark = heldMark(x, y, at) ?? mark
  }
  if (mark === null) {
    return null
  }
  const spec = lookup.hostSpecOf(mark.sysId, mark.host)
  const planet = (slot: number) => spec.planets.find((p) => p.index === slot)
  const names: TripNames = {
    world: (slot) => planet(slot)?.name ?? '',
    moon: (slot, moon) => planet(slot)?.moons[moon]?.name ?? '',
  }
  return { mark, text: tripTipOf(mark.trip, names, mark.year) }
}
