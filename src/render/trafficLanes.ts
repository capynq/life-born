import { AU_PER_X } from '../systems/constants'
import type { PlanetSpec } from '../systems'
import {
  HOP_TRIP_S,
  MAX_BUILDER_SOURCES,
  MAX_HOP_LANES,
  MAX_MOON_LANES,
  MAX_SHUTTLES,
  MOON_HOP_YEARS,
  MOON_TRIP_S,
  NEAR_WORLDS,
  SHUTTLE_TRIP_S,
  SHUTTLE_YEARS,
  BUILDER_TRIP_S,
} from './sceneTraffic.constants'
import type { SystemCraft } from './trafficTypes'

/* The lanes of one system's craft (LB-133 step 6): pure. Every lane runs between real bodies of the drawn system: the seat world and its moons, the seat and the other worlds (nearest first), the seat and the habitats of its ring, and the inner rocky worlds (or the builder's seat) and the swarm's shell. */

export const LANE = { hop: 0, moon: 1, shuttle: 2, builders: 3 } as const

export interface Lane {
  kind: number
  from: PlanetSpec
  /* The world at the far end of a hop, null otherwise. */
  to: PlanetSpec | null
  /* The moon's index for a moon hop, the first habitat for a shuttle, else -1. */
  moon: number
  count: number
  /* The real length of one trip, in years. */
  years: number
  /* The wall seconds a trip takes when the lane is drawn as a flow. */
  tripS: number
  /* Craft go both ways (alternate craft head back). */
  both: boolean
}

/* The time of a Hohmann transfer between two circular orbits round a star of `massSun` suns, in years: half the period of the ellipse that touches both. */
export function hohmannYears(xa: number, xb: number, massSun: number): number {
  const a = ((xa + xb) / 2) * AU_PER_X
  return (0.5 * Math.pow(a, 1.5)) / Math.sqrt(Math.max(0.05, massSun))
}

function lane(kind: number, from: PlanetSpec, to: PlanetSpec | null, moon: number, count: number, years: number, tripS: number, both: boolean): Lane {
  return { kind, from, to, moon, count, years, tripS, both }
}

/* The lanes of `craft` over the drawn system's present worlds; `shellX` is the orbit the swarm's shell is sized from. */
export function lanesOf(craft: SystemCraft, planets: readonly PlanetSpec[], massSun: number, shellX: number): Lane[] {
  const out: Lane[] = []
  const seat = craft.seat < 0 || craft.left ? undefined : planets.find((p) => p.index === craft.seat)
  if (seat !== undefined && craft.hops > 0 && craft.busy > 0) {
    for (let j = 0; j < Math.min(MAX_MOON_LANES, seat.moons.length); j++) {
      out.push(lane(LANE.moon, seat, null, j, craft.busy, MOON_HOP_YEARS, MOON_TRIP_S, true))
    }
    const others = planets.filter((p) => p !== seat).sort((p, q) => Math.abs(Math.log(p.x / seat.x)) - Math.abs(Math.log(q.x / seat.x)) || p.index - q.index)
    const reach = craft.hops === 1 ? NEAR_WORLDS : MAX_HOP_LANES
    for (const p of others.slice(0, reach)) {
      out.push(lane(LANE.hop, seat, p, -1, craft.busy, hohmannYears(seat.x, p.x, massSun), HOP_TRIP_S, true))
    }
  }
  if (seat !== undefined && craft.habitats > 0) {
    out.push(lane(LANE.shuttle, seat, null, 0, Math.min(MAX_SHUTTLES, craft.habitats), SHUTTLE_YEARS, SHUTTLE_TRIP_S, true))
  }
  if (craft.builders > 0) {
    const own = craft.builderSeat < 0 ? undefined : planets.find((p) => p.index === craft.builderSeat)
    let sources = own !== undefined ? [own] : planets.filter((p) => p.composition === 'rocky' && p.x < shellX).sort((p, q) => p.x - q.x).slice(0, MAX_BUILDER_SOURCES)
    if (sources.length === 0 && planets.length > 0) {
      sources = [planets.reduce((p, q) => (q.x < p.x ? q : p))]
    }
    for (let s = 0; s < sources.length; s++) {
      const count = Math.floor(craft.builders / sources.length) + (s < craft.builders % sources.length ? 1 : 0)
      if (count > 0) {
        out.push(lane(LANE.builders, sources[s], null, -1, count, hohmannYears(sources[s].x, shellX, massSun), BUILDER_TRIP_S, false))
      }
    }
  }
  return out
}
