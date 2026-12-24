import type { PlanetSpec } from '../systems'
import { TRIP_KIND } from '../systems/civ/trips.constants'
import type { Berth } from './craftDraw'
import { craftLane, type CraftLane } from './craftLane'
import { lightAt } from './craftPlaces'
import { flightOf, flowLane, newFlight, purposeOf, rollOf, rungShare, RUNGS, variedPx } from './flowLane'
import type { Framebuffer } from './framebuffer'
import type { ActiveSystem, SceneState } from './sceneState'
import { homeSlotOf, shellOrbitX } from './sceneSwarms'
import { PURPOSE } from './ships/ships.constants'
import { shownOver } from './stations/stationSize'
import type { CivScene } from './territoryScene'
import { builderWorld, LANE, type Lane } from './trafficLanes'
import type { CraftLeg } from './trafficTypes'
import { BowBook } from './yards/bowBook'
import { berthOf, bigBerth, drawYard, startOf, type YardView } from './yards/drawYard'
import { bowSide, leaveSlip, type Leg, type Stand } from './yards/leaveSlip'
import { SlipBook, slipOfRung, type Slip, type YardSite } from './yards/yardRule'
import { YardStand } from './yards/yardStand'

/* The yards of a system (LB-143, step 9), drawn before its craft: each shows in its slips the very ships that leave next, and the craft ask here where they set out from. */

interface Yard {
  sysId: number
  key: number
  site: YardSite
  view: YardView
  /* How far it is there beside its own parts (YardStand). */
  level: number
}

export interface YardsView {
  seed: number
  zoom: number
  alpha: number
  /* The seconds the system turns by. */
  t: number
  planets: readonly PlanetSpec[]
  /* The lanes of the steady flow. */
  lanes: readonly Lane[]
}

export const NO_LANES: readonly Lane[] = []
const drawn: Yard[] = []
const stand = new YardStand()
const bows = new BowBook()
const slipway: Stand = { x: 0, y: 0, a: 0 }
const flight = newFlight()

/* A new draw begins: the berths of the last are let go. */
export function clearBerths(): void {
  drawn.length = 0
  stand.begin()
  bows.begin()
}

/* Everything kept is let go, as when the universe changes. */
export function forgetBerths(): void {
  drawn.length = 0
  stand.forget()
  bows.forget()
}

/* What stands in the slips of the lane `l` the builders leave by: the next craft of the flow, or of the real trips where those fly the lane. */
function slipsOf(state: SceneState, sys: ActiveSystem, l: Lane, civ: CivScene, v: YardsView): readonly Slip[] {
  const book = new SlipBook()
  const f = flowLane(state, sys, l, civ, v.zoom, v.t)
  for (let i = 0; i < RUNGS; i++) {
    const share = rungShare(f, i)
    book.open(i, share)
    for (let k = 0; k < l.count && share > 0 && !f.h.real; k++) {
      flightOf(f, k, i, flight)
      const roll = rollOf(flight.own, flight.number + 1)
      const purpose = purposeOf(LANE.builders, 0, roll)
      book.see(slipOfRung(i), share, flight.done, 1 - flight.done, purpose, variedPx(purpose, v.zoom, roll))
    }
  }
  if (!f.h.real) {
    return book.all()
  }
  for (const trips of [civ.trips, civ.tripsDue]) {
    for (const trip of trips) {
      if (trip.kind === TRIP_KIND.builder && trip.fromSlot === l.from.index) {
        book.seeTrip(trip, civ.tripYear, PURPOSE.builder, variedPx(PURPOSE.builder, v.zoom, trip.id))
      }
    }
  }
  return book.all()
}

/* The world a yard hangs by. Builders with no seat here leave from the one the drawn system tells; once they are gone their yard stays where it was. */
function worldOf(sys: ActiveSystem, site: YardSite, civ: CivScene, planets: readonly PlanetSpec[]): PlanetSpec | undefined {
  const last = site.slot < 0 && site.swarm !== null && site.swarm.left < Infinity ? stand.worldOf(sys.sysId, site.civ) : undefined
  const own = planets.find((p) => p.index === (last ?? site.slot))
  return own !== undefined || site.swarm === null || planets.length === 0 ? own : builderWorld(planets, site.slot, shellOrbitX(sys.full, sys.light, homeSlotOf(civ.homeRings.get(sys.id), site.hue)))
}

/* The yards of a system by the world each hangs by, never two over one: builders with no seat here leave from a world only the drawn system tells, and a colony ship may have left from the same. A people then has both in one yard, and of two peoples the builders keep it. */
function yardsByWorld(sys: ActiveSystem, civ: CivScene, planets: readonly PlanetSpec[]): Map<number, YardSite> {
  const out = new Map<number, YardSite>()
  for (const site of civ.yards.get(sys.sysId) ?? []) {
    const from = worldOf(sys, site, civ, planets)
    if (from === undefined) {
      continue
    }
    const other = out.get(from.index)
    const [first, second] = other === undefined || site.swarm !== null ? [site, other] : [other, site]
    const joined = second !== undefined && second.civ === first.civ
    out.set(from.index, joined ? { ...first, slot: from.index, big: first.big ?? second.big } : first)
  }
  return out
}

/* Draws the yards of one system, whose discs are placed. Returns the pixels written. */
export function drawYards(fb: Framebuffer, state: SceneState, sys: ActiveSystem, civ: CivScene, v: YardsView): number {
  let n = 0
  const builders = civ.craft.get(sys.id)?.builderCiv
  for (const yard of stand.step(sys.sysId, yardsByWorld(sys, civ, v.planets), civ.stationClock)) {
    const { site, level } = yard
    const from = v.planets.find((p) => p.index === yard.slot)
    if (from === undefined) {
      continue
    }
    const { key, lay } = craftLane(state, sys, { kind: LANE.builders, from, to: null, moon: -1 }, v.zoom, v.t)
    const l = site.swarm === null || site.civ !== builders ? undefined : v.lanes.find((q) => q.kind === LANE.builders && q.from === from)
    if (l !== undefined) {
      yard.slips = slipsOf(state, sys, l, civ, v)
    }
    const view: YardView = { seed: v.seed, sysId: sys.sysId, world: lay.a, ...berthOf(lay, v.zoom), light: lightAt(sys, lay.a), zoom: v.zoom, alpha: v.alpha * level, clock: civ.stationClock, slips: yard.slips }
    drawn.push({ sysId: sys.sysId, key, site, view, level })
    n += drawYard(fb, site, view, yard.wanted)
  }
  return n
}

/* Where a craft of slip `slip` sets out from on the builders' lane, or a craft that comes `back` ends. */
export function berthOn(lane: CraftLane, slip: number, zoom: number, back: boolean, out: Berth): Berth {
  const yard = drawn.find((y) => y.key === lane.key && y.site.swarm !== null)
  startOf(yard, lane.lay, slip, zoom, back, out)
  out.share *= yard?.level ?? 1
  return out
}

export interface BigBerth {
  x: number
  y: number
  heading: number
  /* How far the big slip is there, 0 to 1. */
  share: number
  /* The side the ship bows to as it turns, 1 or -1. */
  bow: number
}

/* The big slip a colony ship leaves from onto the straight leg `way`, null where there is none. The launch is what puts the slip there, so for the ship it stands whole from the first, however far the scaffold has come in. */
export function legBerth(sysId: number, leg: Pick<CraftLeg, 'civ' | 'slot' | 'far' | 'probe' | 'inbound'>, way: Pick<Leg, 'ux' | 'uy'>): BigBerth | null {
  if (leg.probe || leg.inbound) {
    return null
  }
  const yard = drawn.find((y) => y.sysId === sysId && y.site.big !== null && y.site.civ === leg.civ && y.site.slot === leg.slot)
  if (yard === undefined) {
    return null
  }
  const berth = bigBerth(yard.site, yard.view)
  return { ...berth, share: shownOver(yard.view.world.r) * yard.level, bow: bows.sideOf(sysId, leg, bowSide(berth.heading, way)) }
}

/* Where a ship is at share `u` of its straight leg, into `out`: from behind its world, or as far as the big slip `big` is there, off that. */
export function onLeg(big: BigBerth | null, leg: Leg, u: number, out: Stand): void {
  out.x = leg.x + leg.ux * leg.len * u
  out.y = leg.y + leg.uy * leg.len * u
  out.a = Math.atan2(leg.uy, leg.ux)
  if (big === null) {
    return
  }
  leaveSlip(big, leg, u, slipway)
  out.x += (slipway.x - out.x) * big.share
  out.y += (slipway.y - out.y) * big.share
  out.a += Math.atan2(Math.sin(slipway.a - out.a), Math.cos(slipway.a - out.a)) * big.share
}
