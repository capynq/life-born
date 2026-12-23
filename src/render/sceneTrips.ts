import type { PlanetSpec } from '../systems'
import { hash32 } from '../sim/rng'
import { TRIP_KIND, TRIP_PLACE } from '../systems/civ/trips.constants'
import type { Framebuffer } from './framebuffer'
import { moonPathsPx } from './moonLayout'
import { moonAnchorInto, moonVisible, planetAnchorInto, type Point } from './planetGeometry'
import { drawnPlanetPx } from './planetSize'
import { ringHabitatInto, ringMarkHabitats } from './sceneSwarms'
import { shellRadiusPx } from './swarmStars'
import type { ActiveSystem } from './sceneState'
import { BUILDER_DEPTH, BUILDER_SPREAD, FLASH_INKS, HOP_BEND, MOON_BEND, SHUTTLE_MIN_PX } from './sceneTraffic.constants'
import { RING_MARK_PAD_PX } from './homeRingMark.constants'
import { handover, laneKey, rowDrawn } from './trafficHandover'
import { LANE } from './trafficLanes'
import { arc, at, craftAt, head, path, put } from './trafficPath'
import type { CivScene } from './territoryScene'
import type { SystemCraft, TripCraft } from './trafficTypes'

/* The watched system's real trips in the system view (LB-133 sysTrips; design 3.1): one craft a row, at its true share of its trip between the drawn places of its real ends (a world, a moon, a ring habitat, the swarm's shell), on the same arcs and in the same hull as the steady flow, on the lanes the handover gives to the rows (trafficHandover.ts). A recalled craft flies home from where it turned; a lost one is a small dim flash at its place. Each drawn craft's head is kept for the hover (tripMarks). Returns the pixels written. */

const UNIT = 1 / 4294967296
const a: Point = { x: 0, y: 0 }
const b: Point = { x: 0, y: 0 }
const c: Point = { x: 0, y: 0 }
const moonOrbits: number[] = []

/* A drawn trip: its row, its system, its host star's body id, its head in framebuffer pixels and the trip clock's year it was drawn at. */
export interface TripMark {
  trip: TripCraft
  sysId: number
  host: number
  x: number
  y: number
  year: number
}

const marks: TripMark[] = []
let markCount = 0

/* The trips drawn by the last frame, heads in framebuffer pixels. */
export function tripMarks(): readonly TripMark[] {
  return marks.slice(0, markCount)
}

/* The drawn trip whose head is nearest (x, y) in framebuffer pixels, within `r`; null for none. */
export function tripMarkAt(x: number, y: number, r: number): TripMark | null {
  let best: TripMark | null = null
  let bestD = r
  for (let k = 0; k < markCount; k++) {
    const d = Math.hypot(marks[k].x + 0.5 - x, marks[k].y + 0.5 - y)
    if (d <= bestD) {
      best = marks[k]
      bestD = d
    }
  }
  return best
}

/* Forgets the drawn trips (a frame with no system view). */
export function clearTripMarks(): void {
  markCount = 0
}

function mark(trip: TripCraft, sys: ActiveSystem, x: number, y: number, year: number): void {
  const m = marks[markCount] ?? { trip, sysId: sys.sysId, host: sys.id, x, y, year }
  m.trip = trip
  m.sysId = sys.sysId
  m.host = sys.id
  m.x = x
  m.y = y
  m.year = year
  marks[markCount++] = m
}

/* A trip's lane: its kind (LANE), the world it is drawn from (A), the moon, habitat or world at the far end (B), and whether the row flies B to A. */
interface Lane {
  kind: number
  world: number
  far: number
  inbound: boolean
}

const lane: Lane = { kind: 0, world: -1, far: -1, inbound: false }

function laneOf(t: TripCraft): Lane | null {
  if (t.kind === TRIP_KIND.hop && t.fromSlot >= 0 && t.toSlot >= 0 && (t.fromMoon >= 0 || t.toSub >= 0)) {
    return Object.assign(lane, { kind: LANE.moon, world: t.fromSlot, far: t.toSub >= 0 ? t.toSub : t.fromMoon, inbound: t.fromMoon >= 0 })
  }
  if (t.kind === TRIP_KIND.hop && t.fromSlot >= 0 && t.toSlot >= 0) {
    return Object.assign(lane, { kind: LANE.hop, world: t.fromSlot, far: t.toSlot, inbound: false })
  }
  if (t.kind === TRIP_KIND.shuttle) {
    const out = t.toSlot === TRIP_PLACE.ring
    return Object.assign(lane, { kind: LANE.shuttle, world: out ? t.fromSlot : t.toSlot, far: out ? t.toSub : t.fromMoon, inbound: !out })
  }
  if (t.kind === TRIP_KIND.builder && t.fromSlot >= 0 && t.toSlot === TRIP_PLACE.shell) {
    return Object.assign(lane, { kind: LANE.builders, world: t.fromSlot, far: -1, inbound: false })
  }
  return null
}

function keyOf(sysId: number, l: Lane): number {
  if (l.kind === LANE.hop) {
    return laneKey(sysId, l.kind, Math.min(l.world, l.far), Math.max(l.world, l.far))
  }
  return laneKey(sysId, l.kind, l.world, l.kind === LANE.moon ? l.far : -1)
}

/* The path of lane `l` from its world at `a`, into trafficPath's path; the ends' clearances, or null when the far end is not drawn now. */
function pathOf(sys: ActiveSystem, l: Lane, from: PlanetSpec, planets: readonly PlanetSpec[], craft: SystemCraft | undefined, zoom: number, t: number): { endA: number; endB: number } | null {
  const fromPx = drawnPlanetPx(sys.full, from, zoom)
  if (l.kind === LANE.hop) {
    const to = planets.find((p) => p.index === l.far)
    if (to === undefined) {
      return null
    }
    planetAnchorInto(b, sys.sx, sys.sy, zoom, to, t)
    arc(a.x, a.y, b.x, b.y, sys.sx, sys.sy, HOP_BEND, false)
    return { endA: fromPx + 1, endB: drawnPlanetPx(sys.full, to, zoom) + 1 }
  }
  if (l.kind === LANE.moon) {
    const orbit = moonPathsPx(sys.full, from, zoom, moonOrbits)[l.far]
    if (orbit === undefined || !moonVisible(orbit, fromPx) || from.moons[l.far] === undefined) {
      return null
    }
    moonAnchorInto(b, a.x, a.y, orbit, from.moons[l.far], t)
    arc(a.x, a.y, b.x, b.y, sys.sx, sys.sy, MOON_BEND, true)
    return { endA: fromPx + 1, endB: 1 }
  }
  if (l.kind === LANE.shuttle) {
    const rr = fromPx + RING_MARK_PAD_PX
    const habitats = craft === undefined ? 0 : ringMarkHabitats(craft.ring, rr)
    if (craft === undefined || rr < SHUTTLE_MIN_PX || habitats === 0) {
      return null
    }
    ringHabitatInto(b, a.x, a.y, rr, craft.ring, Math.max(0, l.far) % habitats, habitats)
    arc(a.x, a.y, b.x + 0.5, b.y + 0.5, sys.sx, sys.sy, MOON_BEND, true)
    return { endA: 0, endB: 0 }
  }
  const r = shellRadiusPx(sys, zoom) * BUILDER_DEPTH
  const ang = Math.atan2(a.y - sys.sy, a.x - sys.sx) + BUILDER_SPREAD * (2 * hash32(sys.sysId * 7 + l.world, 1) * UNIT - 1)
  arc(a.x, a.y, sys.sx + r * Math.cos(ang), sys.sy + r * Math.sin(ang), sys.sx, sys.sy, HOP_BEND, false)
  return { endA: fromPx + 1, endB: 0 }
}

/* A loss: a plus of FLASH_INKS at the craft's place, its arms dimming out as the flash ages. */
function flashAt(fb: Framebuffer, u: number, age: number): number {
  at(u, c)
  const step = Math.min(FLASH_INKS.length - 1, Math.floor(age * FLASH_INKS.length))
  let n = put(fb, c.x, c.y, FLASH_INKS[step])
  if (age < 2 / 3) {
    const ink = FLASH_INKS[Math.min(FLASH_INKS.length - 1, step + 1)]
    n += put(fb, c.x + 1, c.y, ink) + put(fb, c.x - 1, c.y, ink) + put(fb, c.x, c.y + 1, ink) + put(fb, c.x, c.y - 1, ink)
  }
  return n
}

/* Whether a lane keeps to a world of the bits `over`: a moon hop or a shuttle of its. */
export function staysNear(kind: number, slot: number, over: number): boolean {
  return (kind === LANE.moon || kind === LANE.shuttle) && ((over >>> slot) & 1) === 1
}

/* The real trips of `sys` (the system civ.trips belong to). `craft` is its steady traffic, for the ring and the swarm's hue; `planets` the worlds drawn now. With `over` only the craft that keep to those worlds are drawn, once more, and none is noted again. */
export function drawTrips(fb: Framebuffer, sys: ActiveSystem, craft: SystemCraft | undefined, planets: readonly PlanetSpec[], civ: CivScene, zoom: number, t: number, over = 0): number {
  const live = civ.tripLive && civ.tripSys === sys.sysId
  let n = 0
  for (const trip of civ.trips) {
    const l = laneOf(trip)
    const from = l === null ? undefined : planets.find((p) => p.index === l.world)
    if (l === null || from === undefined || (over !== 0 && !staysNear(l.kind, l.world, over))) {
      continue
    }
    const h = handover(keyOf(sys.sysId, l), trip.arrive - trip.depart, civ.tripPace, live, civ.tripYear, Number.NaN)
    if (!rowDrawn(h, trip.depart)) {
      continue
    }
    const inbound = l.inbound
    planetAnchorInto(a, sys.sx, sys.sy, zoom, from, t)
    const ends = pathOf(sys, l, from, planets, craft, zoom, t)
    if (ends === null) {
      continue
    }
    const u = inbound ? 1 - trip.u : trip.u
    if (trip.flash >= 0) {
      n += flashAt(fb, u, trip.flash)
      if (over === 0) {
        at(u, c)
        mark(trip, sys, c.x, c.y, civ.tripYear)
      }
      continue
    }
    n += craftAt(fb, u, inbound !== trip.back, ends.endA, ends.endB)
    if (over === 0 && !Number.isNaN(head.x) && path.len > 0) {
      mark(trip, sys, head.x, head.y, civ.tripYear)
    }
  }
  return n
}
