import type { PlanetSpec } from '../systems'
import { hash32 } from '../sim/rng'
import { TRIP_CARGO, TRIP_KIND, TRIP_PLACE } from '../systems/civ/trips.constants'
import { passOver } from './craftDiscs'
import { drawOnWay, faceSpot, putCraftPixel, type Berth, type Craft } from './craftDraw'
import { craftLane, keyOf, turnedOf, wayOf, type LaneRef } from './craftLane'
import { tripMark, type TripMark } from './craftMarks'
import { alongAt } from './craftWay'
import { variedPx } from './flowLane'
import type { Framebuffer } from './framebuffer'
import type { ActiveSystem, SceneState } from './sceneState'
import { berthOn } from './sceneYards'
import { FLASH_INKS, TRIP_BURN } from './sceneTraffic.constants'
import { familyOf } from './ships/family'
import { PURPOSE } from './ships/ships.constants'
import { handover, rowDrawn } from './trafficHandover'
import { LANE } from './trafficLanes'
import type { CivScene } from './territoryScene'
import type { TripCraft } from './trafficTypes'
import { slipOfTrip } from './yards/yardRule'

/* The watched system's real trips (LB-133 sysTrips; design 3.1): one craft a row, at its share of its trip, on the same lanes and ways as the steady flow and in its people's ships, on the lanes the handover gives to the rows (trafficHandover.ts). Their engines burn brighter than the flow's, and only they answer the pointer (craftMarks.ts). A recalled craft flies home from where it turned; a lost one is a small dim flash at its place. */

const berth: Berth = { x: 0, y: 0, over: 1, share: 0, slip: 1 }
const craft: Craft = { purpose: 0, family: familyOf(0, 0, 0), len: 0, light: 0, burn: TRIP_BURN }

/* What flies a real trip, by its load: collectors go by builder, people by liner between worlds and by shuttle near home, ore by freighter or miner. */
function purposeOf(trip: TripCraft, lane: number): number {
  if (trip.cargo === TRIP_CARGO.collectors) {
    return PURPOSE.builder
  }
  if (lane === LANE.shuttle || trip.cargo === TRIP_CARGO.people) {
    return lane === LANE.hop ? PURPOSE.liner : PURPOSE.shuttle
  }
  return hash32(trip.id, 0) % 3 === 0 ? PURPOSE.miner : PURPOSE.freighter
}

interface RowLane extends LaneRef {
  /* The row flies from the lane's far end to its world. */
  inbound: boolean
}

const row: RowLane = { kind: LANE.hop, from: null as unknown as PlanetSpec, to: null, moon: -1, inbound: false }

function worldAt(planets: readonly PlanetSpec[], slot: number): PlanetSpec | undefined {
  for (let k = 0; k < planets.length; k++) {
    if (planets[k].index === slot) {
      return planets[k]
    }
  }
  return undefined
}

function rowLane(kind: number, from: PlanetSpec, to: PlanetSpec | null, moon: number, inbound: boolean): RowLane {
  row.kind = kind
  row.from = from
  row.to = to
  row.moon = moon
  row.inbound = inbound
  return row
}

/* The lane a row flies, one object used again for the next row. */
function laneOf(t: TripCraft, planets: readonly PlanetSpec[]): RowLane | null {
  const from = worldAt(planets, t.fromSlot)
  const to = worldAt(planets, t.toSlot)
  if (t.kind === TRIP_KIND.hop) {
    if (from === undefined || to === undefined) {
      return null
    }
    if (t.fromMoon < 0 && t.toSub < 0) {
      return rowLane(LANE.hop, from, to, -1, false)
    }
    const moon = t.toSub >= 0 ? t.toSub : t.fromMoon
    return moon < from.moons.length ? rowLane(LANE.moon, from, null, moon, t.toSub < 0) : null
  }
  if (t.kind === TRIP_KIND.shuttle) {
    const out = t.toSlot === TRIP_PLACE.ring
    const home = out ? from : to
    return home === undefined ? null : rowLane(LANE.shuttle, home, null, 0, !out)
  }
  return t.kind === TRIP_KIND.builder && t.toSlot === TRIP_PLACE.shell && from !== undefined ? rowLane(LANE.builders, from, null, -1, false) : null
}

/* A loss: a plus of FLASH_INKS at the craft's place, its arms dimming out as the flash ages. */
function flashAt(fb: Framebuffer, at: TripMark, age: number): number {
  const step = Math.min(FLASH_INKS.length - 1, Math.floor(age * FLASH_INKS.length))
  let n = putCraftPixel(fb, at.x, at.y, FLASH_INKS[step])
  if (age < 2 / 3) {
    const ink = FLASH_INKS[Math.min(FLASH_INKS.length - 1, step + 1)]
    n += putCraftPixel(fb, at.x + 1, at.y, ink) + putCraftPixel(fb, at.x - 1, at.y, ink) + putCraftPixel(fb, at.x, at.y + 1, ink) + putCraftPixel(fb, at.x, at.y - 1, ink)
  }
  return n
}

/* The real trips of `sys` (the system civ.trips belong to) between the worlds present now. Returns the pixels written. */
export function drawTrips(fb: Framebuffer, state: SceneState, sys: ActiveSystem, planets: readonly PlanetSpec[], civ: CivScene, seed: number, zoom: number, t: number, alpha: number): number {
  const live = civ.tripLive && civ.tripSys === sys.sysId
  let n = 0
  for (const trip of civ.trips) {
    const l = laneOf(trip, planets)
    if (l === null || !rowDrawn(handover(keyOf(sys.sysId, l), trip.arrive - trip.depart, civ.tripPace, live, civ.tripYear, Number.NaN), trip.depart)) {
      continue
    }
    const lane = craftLane(state, sys, l, zoom, t)
    if (lane.shown <= 0) {
      continue
    }
    /* The row flies from the lane's B end to its A end. */
    const homeward = l.inbound !== turnedOf(l)
    const u = homeward ? 1 - trip.u : trip.u
    const way = wayOf(lane, -1 - trip.id, 0, u, homeward)
    const d = alongAt(way, lane.lay, u, true)
    const back = homeward !== trip.back
    const mark = tripMark(trip, sys, civ.tripYear)
    craft.purpose = purposeOf(trip, l.kind)
    craft.family = familyOf(seed, trip.civ, civ.civHue(trip.civ))
    craft.light = Math.atan2(sys.sy - lane.lay.a.y, sys.sx - lane.lay.a.x)
    craft.len = variedPx(craft.purpose, zoom, trip.id) * lane.shown * alpha
    if (trip.flash >= 0) {
      passOver(faceSpot(way, d, back, craft.len, lane.discs, mark))
      n += flashAt(fb, mark, trip.flash)
      passOver(-1)
      continue
    }
    const builder = l.kind === LANE.builders
    if (builder) {
      berthOn(lane, slipOfTrip(trip.id), zoom, back, berth)
      berth.share *= berth.slip
    }
    n += drawOnWay(fb, way, lane.lay, d, back, craft, lane.discs, mark, builder ? berth : null)
  }
  return n
}
