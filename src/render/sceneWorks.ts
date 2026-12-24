import type { PlanetSpec } from '../systems'
import type { BeltSpec } from '../systems/types'
import { pairKeepsBelt } from '../systems/pairOrbit'
import { discOf, ringPx } from './craftLane'
import { lightAt, planetPlace, viewTurnOf } from './craftPlaces'
import type { End } from './craftWay'
import type { Framebuffer } from './framebuffer'
import { clearGuard, drawGuard, forgetGuard, guardDiscs, type GuardView } from './guard/drawGuard'
import { clearMining, drawMining, miningDiscs } from './mining/drawMining'
import { forgetMiningPictures } from './mining/miningPicture'
import type { ActiveSystem, SceneState } from './sceneState'
import { clearBerths, forgetBerths } from './sceneYards'
import { clearSights, drawSight, forgetSights, sightDiscs } from './sights/drawSight'
import { forgetStations } from './stations/drawStations'
import { clearSeats, drawSeat, seatDiscs, type StationSeat } from './stations/stationHomes'
import type { TagDisc } from './systemTag'
import type { CivScene } from './territoryScene'
import { clearYards, forgetYards, yardDiscs } from './yards/drawYard'

/* What a people keeps in space round the worlds of a system (LB-143), drawn with its craft: stations and ferries, miners, the ships and wrecks of its wars, and the rare sights. The yards are drawn before the craft (sceneYards.ts). */

export interface WorksView {
  /* The universe's seed. */
  seed: number
  zoom: number
  alpha: number
  /* The seconds the system turns by. */
  t: number
  planets: readonly PlanetSpec[]
}

const seatAt: End = { x: 0, y: 0, r: 0 }
const mineAt: End = { x: 0, y: 0, r: 0 }
const guardAt: End = { x: 0, y: 0, r: 0 }

/* The room all of it took in the last draw, for the names beside it. */
export const worksDiscs = (): readonly TagDisc[] => [...seatDiscs(), ...miningDiscs(), ...guardDiscs(), ...yardDiscs(), ...sightDiscs()]

export function clearWorks(): void {
  clearSeats()
  clearMining()
  clearGuard()
  clearYards()
  clearBerths()
  clearSights()
}

/* Everything kept is let go, as when the universe changes. */
export function forgetWorks(): void {
  forgetStations()
  forgetMiningPictures()
  forgetGuard()
  forgetYards()
  forgetBerths()
  forgetSights()
}

function drawOverSeat(fb: Framebuffer, state: SceneState, sys: ActiveSystem, seat: StationSeat, civ: CivScene, v: WorksView): number {
  const p = v.planets.find((q) => q.index === seat.slot)
  if (p === undefined) {
    return 0
  }
  const { seed, zoom, alpha, t } = v
  const at = planetPlace(state, sys, p, zoom, t, seatAt)
  return drawSeat(fb, seat, { seed, sysId: sys.sysId, at, disc: discOf(seat.slot, -1), light: lightAt(sys, at), zoom, alpha, ringReach: ringPx(at.r, zoom) / at.r, clock: civ.stationClock, time: t, wall: state.realTime, turned: viewTurnOf(state, sys, seat.slot), rig: civ.rigAt(sys.id, seat.slot) })
}

/* The belts as the system's ground lays them, each from its own seed. */
function beltsOf(sys: ActiveSystem): { belt: BeltSpec; seed: number }[] {
  const { pair } = sys
  return sys.spec.belts.map((belt, k) => ({ belt, seed: sys.sysId + k })).filter(({ belt }) => pair === null || pairKeepsBelt(pair, belt))
}

/* The ships and wrecks of a war, and the rare sight, on one side of their worlds. */
function drawGuards(fb: Framebuffer, state: SceneState, sys: ActiveSystem, civ: CivScene, v: WorksView, near: boolean): number {
  const { seed, zoom, alpha, t } = v
  let n = 0
  for (const site of civ.guards.get(sys.sysId) ?? []) {
    const p = v.planets.find((q) => q.index === site.slot)
    if (p !== undefined) {
      const at = planetPlace(state, sys, p, zoom, t, guardAt)
      const view: GuardView = { seed, sysId: sys.sysId, at, disc: discOf(site.slot, -1), light: lightAt(sys, at), zoom, alpha, clock: civ.stationClock, year: civ.worldYear }
      n += drawGuard(fb, site, view, near)
    }
  }
  const sight = civ.sights.get(sys.sysId)
  const p = sight === undefined ? undefined : v.planets.find((q) => q.index === sight.slot)
  if (sight === undefined || p === undefined) {
    return n
  }
  const at = planetPlace(state, sys, p, zoom, t, guardAt)
  return n + drawSight(fb, sight, { seed, sysId: sys.sysId, at, disc: discOf(sight.slot, -1), light: lightAt(sys, at), zoom, alpha, clock: civ.stationClock }, near)
}

/* Draws it all for one system, whose discs are placed. Returns the pixels written. */
export function drawWorks(fb: Framebuffer, state: SceneState, sys: ActiveSystem, civ: CivScene, v: WorksView): number {
  const { seed, zoom, alpha, t, planets } = v
  const seats = civ.stations.get(sys.sysId) ?? []
  let n = 0
  for (const seat of seats) {
    n += drawMining(fb, seat, { seed, sysId: sys.sysId, sx: sys.sx, sy: sys.sy, planets, belts: beltsOf(sys), zoom, alpha, t, clock: civ.mineClock, placeOf: (p) => planetPlace(state, sys, p, zoom, t, mineAt), discOf: (slot) => discOf(slot, -1) })
  }
  n += drawGuards(fb, state, sys, civ, v, false)
  for (const seat of seats) {
    n += drawOverSeat(fb, state, sys, seat, civ, v)
  }
  return n + drawGuards(fb, state, sys, civ, v, true)
}
