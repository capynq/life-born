import { AU_PER_X } from '../systems/constants'
import type { PlanetSpec } from '../systems'
import { BUILDER_SPEED_PX, HOP_SPEED_PX, MAX_HOP_LANES, MAX_MOON_LANES, MAX_SHUTTLES, MOON_HOP_YEARS, MOON_SPEED_PX, NEAR_WORLDS, SHUTTLE_SPEED_PX, SHUTTLE_YEARS } from './sceneTraffic.constants'
import type { SystemCraft } from './trafficTypes'

/* The lanes of one system's craft (LB-133 step 6): pure. Every lane runs between real bodies of the drawn system: the seat world and its moons, the seat and the other worlds (nearest first), the seat and the habitats of its ring, and one world (the builder's seat, else the innermost rocky world inside the shell) and the swarm's shell. */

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
  /* The screen speed of its craft, in CSS pixels a second, when the real trip is quicker to watch than that. */
  speedPx: number
  /* Craft go both ways (alternate craft head back). */
  both: boolean
}

/* The time of a Hohmann transfer between two circular orbits round a star of `massSun` suns, in years: half the period of the ellipse that touches both. */
export function hohmannYears(xa: number, xb: number, massSun: number): number {
  const a = ((xa + xb) / 2) * AU_PER_X
  return (0.5 * Math.pow(a, 1.5)) / Math.sqrt(Math.max(0.05, massSun))
}

function lane(kind: number, from: PlanetSpec, to: PlanetSpec | null, moon: number, count: number, years: number, speedPx: number, both: boolean): Lane {
  return { kind, from, to, moon, count, years, speedPx, both }
}

/* The lanes of `craft` over the drawn system's present worlds; `shellX` is the orbit the swarm's shell is sized from. */
export function lanesOf(craft: SystemCraft, planets: readonly PlanetSpec[], massSun: number, shellX: number): Lane[] {
  const out: Lane[] = []
  const seat = craft.seat < 0 || craft.left ? undefined : planets.find((p) => p.index === craft.seat)
  if (seat !== undefined && craft.hops > 0 && craft.busy > 0) {
    const moons = Math.max(1, Math.round(craft.busy))
    for (let j = 0; j < Math.min(MAX_MOON_LANES, seat.moons.length); j++) {
      out.push(lane(LANE.moon, seat, null, j, moons, MOON_HOP_YEARS, MOON_SPEED_PX, true))
    }
    const others = planets.filter((p) => p !== seat).sort((p, q) => Math.abs(Math.log(p.x / seat.x)) - Math.abs(Math.log(q.x / seat.x)) || p.index - q.index)
    const hops = others.slice(0, craft.hops === 1 ? NEAR_WORLDS : MAX_HOP_LANES)
    const total = Math.max(1, Math.round(hops.length * craft.busy))
    for (let j = 0; j < hops.length; j++) {
      const count = Math.floor(total / hops.length) + (j < total % hops.length ? 1 : 0)
      if (count > 0) {
        out.push(lane(LANE.hop, seat, hops[j], -1, count, hohmannYears(seat.x, hops[j].x, massSun), HOP_SPEED_PX, true))
      }
    }
  }
  if (seat !== undefined && craft.habitats > 0) {
    out.push(lane(LANE.shuttle, seat, null, 0, Math.min(MAX_SHUTTLES, craft.habitats), SHUTTLE_YEARS, SHUTTLE_SPEED_PX, true))
  }
  if (craft.builders > 0 && planets.length > 0) {
    const own = craft.builderSeat < 0 ? undefined : planets.find((p) => p.index === craft.builderSeat)
    const inner = planets.filter((p) => p.composition === 'rocky' && p.x < shellX).sort((p, q) => p.x - q.x)[0]
    const from = own ?? inner ?? planets.reduce((p, q) => (q.x < p.x ? q : p))
    out.push(lane(LANE.builders, from, null, -1, craft.builders, hohmannYears(from.x, shellX, massSun), BUILDER_SPEED_PX, false))
  }
  return out
}
