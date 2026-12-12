import type { TripCraft } from '../render/trafficTypes'
import { TRIP_KIND, TRIP_OUTCOME, TRIP_PLACE } from '../worker/sysTripsTables'
import { TRIP_ARRIVED, TRIP_CARGO_WORDS, TRIP_EDGE, TRIP_KIND_WORDS, TRIP_LOST, TRIP_MOON_HOP, TRIP_RECALLED, TRIP_SWARM, tripArrives, tripHabitat, tripLine, tripSpan } from '../ui/trafficText'

/* A real trip's hover text (LB-133 sysTrips): its kind, its two ends by their names (a world or a moon from the name book, a ring habitat by number, the swarm), its cargo, and when it arrives, or that it arrived, was recalled or was lost. Pure. */

export interface TripNames {
  world(slot: number): string
  moon(slot: number, moon: number): string
}

function endName(slot: number, sub: number, names: TripNames): string {
  if (slot === TRIP_PLACE.shell) {
    return TRIP_SWARM
  }
  if (slot === TRIP_PLACE.ring) {
    return tripHabitat(sub + 1)
  }
  if (slot === TRIP_PLACE.edge || slot < 0) {
    return TRIP_EDGE
  }
  return sub >= 0 ? names.moon(slot, sub) : names.world(slot)
}

export function tripTipOf(t: TripCraft, names: TripNames, year: number): string {
  const moonHop = t.kind === TRIP_KIND.hop && (t.fromMoon >= 0 || t.toSub >= 0)
  const kind = moonHop ? TRIP_MOON_HOP : (TRIP_KIND_WORDS[t.kind] ?? TRIP_KIND_WORDS[0])
  const from = endName(t.fromSlot, t.fromSlot === TRIP_PLACE.ring || t.fromSlot >= 0 ? t.fromMoon : -1, names)
  const to = endName(t.toSlot, t.toSub, names)
  let state: string
  if (t.outcome === TRIP_OUTCOME.lost) {
    state = TRIP_LOST
  } else if (t.outcome === TRIP_OUTCOME.recalled) {
    state = TRIP_RECALLED
  } else if (t.outcome === TRIP_OUTCOME.arrived || year >= t.arrive) {
    state = TRIP_ARRIVED
  } else {
    state = tripArrives(tripSpan(t.arrive - year))
  }
  return tripLine(kind, from, to, TRIP_CARGO_WORDS[t.cargo] ?? TRIP_CARGO_WORDS[1], state)
}
