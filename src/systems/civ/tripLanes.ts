import { AU_PER_X } from '../constants'
import type { PlanetSpec } from '../types'
import { habitatsOf, ringOf } from './ring'
import { ratePerYear, swarmBuilding } from './swarm'
import { hzMiddleX, brinkYear, busyOf, laneKeyOf, worldReach } from './trips'
import { hohmannYears } from '../hohmann'
import { TRIP_CARGO, TRIP_KIND, TRIP_PLACE, TRIPS } from './trips.constants'
import type { CivWorld } from './types'

/* One lane of a watched system's trips: a pair of ends, the length of one trip and the years between departures. `both` lanes send every other trip the other way; an end is a planet slot (or a TRIP_PLACE) and a moon or habitat index. `until` is the year after which no trip may leave (an unanswered brink ask), Infinity for none. `cargo` is a TRIP_CARGO, or -1 to pick people or ore by `peopleShare`. */
export interface TripLane {
  key: number
  civ: number
  kind: number
  fromSlot: number
  fromMoon: number
  toSlot: number
  toSub: number
  both: boolean
  cargo: number
  peopleShare: number
  years: number
  period: number
  until: number
}

export interface LaneInputs {
  seed: number
  sysId: number
  /* The graph light of the watched system. */
  light: number
  /* The planets the host keeps, and its mass in suns. */
  planets: readonly PlanetSpec[]
  massSun: number
  year: number
}

function lane(inp: LaneInputs, civ: number, kind: number, from: number, fromMoon: number, to: number, toSub: number, both: boolean, cargo: number, peopleShare: number, years: number, period: number, until: number): TripLane {
  return { key: laneKeyOf({ seed: inp.seed, sysId: inp.sysId, civ, kind, fromSlot: from, fromMoon, toSlot: to, toSub }), civ, kind, fromSlot: from, fromMoon, toSlot: to, toSub, both, cargo, peopleShare, years, period, until }
}

function seatLanes(out: TripLane[], w: CivWorld, inp: LaneInputs): void {
  const { year } = inp
  for (const id of w.live) {
    const civ = w.civs[id]
    const seatLight = civ.seatLight ?? civ.home
    const slot = civ.seatSlot ?? civ.slot
    const busy = busyOf(civ)
    if (seatLight !== inp.light || slot < 0 || !(busy > 0)) {
      continue
    }
    const seat = inp.planets.find((p) => p.index === slot)
    if (seat === undefined) {
      continue
    }
    const until = brinkYear(civ)
    for (let m = 0; m < Math.min(TRIPS.maxMoons, seat.moons.length); m++) {
      out.push(lane(inp, id, TRIP_KIND.hop, slot, -1, slot, m, true, -1, TRIPS.moonPeople, TRIPS.moonYears, Math.max(TRIPS.moonYears, TRIPS.sampleYears) / busy, until))
    }
    const others = inp.planets.filter((p) => p !== seat).sort((p, q) => Math.abs(Math.log(p.x / seat.x)) - Math.abs(Math.log(q.x / seat.x)) || p.index - q.index)
    for (const p of others.slice(0, worldReach(civ))) {
      const years = hohmannYears(seat.x, p.x, inp.massSun)
      out.push(lane(inp, id, TRIP_KIND.hop, slot, -1, p.index, -1, true, -1, TRIPS.hopPeople, years, Math.max(years, TRIPS.sampleYears) / busy, until))
    }
    const habitats = civ.parent < 0 && civ.home === inp.light && civ.slot === slot ? habitatsOf(ringOf(civ, year)) : 0
    const shuttles = Math.min(TRIPS.maxShuttles, habitats)
    for (let h = 0; h < habitats; h++) {
      const each = (busy * shuttles) / habitats
      out.push(lane(inp, id, TRIP_KIND.shuttle, slot, -1, TRIP_PLACE.ring, h, true, TRIP_CARGO.people, 1, TRIPS.shuttleYears, Math.max(TRIPS.shuttleYears, TRIPS.sampleYears) / each, until))
    }
  }
}

/* The builders of a growing swarm: the sim's own growth rule (swarmBuilding), at the sim's own rate (ratePerYear) times TRIPS.swarmLoads loads for the whole star, from the owner's seat world here, else the innermost rocky worlds, to the shell. */
function builderLanes(out: TripLane[], w: CivWorld, inp: LaneInputs): void {
  const t = w.lights
  const light = inp.light
  const owner = t.owner[light]
  const s = t.slotOf[light]
  if (owner < 0 || s < 0 || light >= t.swarm.length) {
    return
  }
  const civ = w.civs[owner]
  if (!swarmBuilding(civ, t, s, light)) {
    return
  }
  const loadsPerYear = ratePerYear(civ, light, t.rich[s]) * TRIPS.swarmLoads
  if (!(loadsPerYear > 0)) {
    return
  }
  const seatSlot = (civ.seatLight ?? civ.home) === light ? (civ.seatSlot ?? civ.slot) : -1
  const own = seatSlot < 0 ? undefined : inp.planets.find((p) => p.index === seatSlot)
  const shellX = own?.x ?? hzMiddleX(inp.massSun, AU_PER_X)
  let sources = own !== undefined ? [own] : inp.planets.filter((p) => p.composition === 'rocky' && p.x < shellX).sort((p, q) => p.x - q.x).slice(0, TRIPS.builderSources)
  if (sources.length === 0 && inp.planets.length > 0) {
    sources = [inp.planets.reduce((p, q) => (q.x < p.x ? q : p))]
  }
  const ends = sources.length === 0 ? [undefined] : sources
  for (const source of ends) {
    const years = hohmannYears(source?.x ?? shellX * 0.5, shellX, inp.massSun)
    const period = Math.max(ends.length / loadsPerYear, Math.max(years, TRIPS.sampleYears) / TRIPS.maxBuilders)
    out.push(lane(inp, owner, TRIP_KIND.builder, source?.index ?? -1, -1, TRIP_PLACE.shell, -1, false, TRIP_CARGO.collectors, 0, years, period, Infinity))
  }
}

/* The lanes of one system at `inp.year`, from the civ world alone. Empty for a system with no people on a seat world and no swarm being built. */
export function tripLanesInto(out: TripLane[], w: CivWorld, inp: LaneInputs): void {
  out.length = 0
  seatLanes(out, w, inp)
  builderLanes(out, w, inp)
}
