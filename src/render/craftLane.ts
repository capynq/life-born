import { planetStateFor, type PlanetSpec } from '../systems'
import { hash32 } from '../sim/rng'
import { ringSpecFor, type RingSpec } from '../surface/rings'
import { RING_HIDES } from './birthDisc/disc.constants'
import { ringOut } from './birthDisc/discBook'
import { moonBasePx, Z0 } from './closeup'
import { addDisc, addRing, clearDiscs } from './craftDiscs'
import { moonPlace, planetPlace, type MoonEnd } from './craftPlaces'
import { carried, layDock, layLane, layRound, layWay, newLay, newWay, passesOutside, windA, windB, type End, type Lay, type Way } from './craftWay'
import { smoothstep } from './flight'
import { RING_MARK_PAD_PX } from './homeRingMark.constants'
import { closeMoonPathsPx, moonPathsPx } from './moonLayout'
import { moonAnchorInto, moonRoomPx, moonShown, planetAnchorInto, planetRadiusPx } from './planetGeometry'
import { BUILDER_BEND, BUILDER_DEPTH, BUILDER_SPREAD, DOCK_BLEND, FADE_DRAWS, HOP_BEND, MOON_BEND, MOON_LANE_FULL_PX, ORBIT_LOW, ORBIT_STEP, ORBIT_STEPS, SHUTTLE_FROM_PX, SHUTTLE_FULL_PX, SHUTTLE_LOW, TURN_MOST } from './sceneTraffic.constants'
import type { ActiveSystem, SceneState } from './sceneState'
import { shellRadiusPx } from './swarmStars'
import { laneKey } from './trafficHandover'
import { LANE } from './trafficLanes'
import { RING_REACH } from '../surface/homeRing.constants'

/* The lanes of a system as laid on the screen this draw (LB-141): one for the steady flow and the real trips alike, so both fly the same way. A lane between two worlds runs from the inner one (A) to the outer one (B), whoever asks for it first (turnedOf), and goes round their star. It keeps, from draw to draw, its bearings, and the way round and the winding each of its craft set out on. */

const UNIT = 1 / 4294967296
const KEEP_DRAWS = 120
const PRUNE_OVER = 256
const WINDS_KEPT = 256
const ROUNDS_KEPT = 8
const orbits: number[] = []
const NONE: End = { x: 0, y: 0, r: 0 }

interface Winding {
  trip: number
  /* The whole turns added to the lane's angle: which way round the star its trip set out. */
  lap: number
  a: number
  b: number
  late: boolean
  /* Which side of a pair's other star its trip set out to pass. */
  outside: boolean
  /* The draw its craft began to fade out in, -1 while it has not. */
  gone: number
}

/* The two ends of a lane: a world, and the world, moon, ring or shell at its far end. */
export interface LaneRef {
  kind: number
  from: PlanetSpec
  to: PlanetSpec | null
  moon: number
}

interface Round {
  lap: number
  lay: Lay
  /* The draw it was last laid in. */
  laid: number
}

export interface CraftLane {
  key: number
  /* The lay a craft setting out now takes: between worlds, the shorter way round the star. */
  lay: Lay
  /* The angle from A to B round the star, carried on past whole turns, and the lays of the ways round in use. NaN for a lane that is not between worlds. */
  turn: number
  lap: number
  rounds: Round[]
  /* The two ends and the star as drawn now, which the ways round are laid from. */
  a: End
  b: End
  star: { x: number; y: number }
  low: number
  discs: [number, number]
  /* How far the lane has come in, 0 to 1. */
  shown: number
  winds: Map<number, Winding>
  /* How much of itself is left to the craft wayOf was last asked for. */
  fade: number
  ways: { lap: number; a: number; b: number; outside: boolean; way: Way }[]
  used: number
  seen: number
}

const lanes = new Map<number, CraftLane>()
const planetDisc = new Map<number, number>()
const rings = new WeakMap<PlanetSpec, { lum: number; cls: string; ring: RingSpec | null; ever: boolean }>()
const homeEnd: End = { x: 0, y: 0, r: 0 }
const toEnd: End = { x: 0, y: 0, r: 0 }
const moonEnd: MoonEnd = { x: 0, y: 0, r: 0, orbit: 0 }
const trueA: End = { x: 0, y: 0, r: 0 }
const trueB: End = { x: 0, y: 0, r: 0 }
const trueLay = newLay()
let draws = 0
/* The other star of the pair and the radius of the first, of the system whose discs were taken last. */
const past: End = { x: 0, y: 0, r: 0 }
let sun = 0

const discKey = (slot: number, moon: number): number => slot * 64 + moon + 1

/* Whether `r` runs against its lane: between two worlds the lane runs outward from the inner one, so a craft of `r` flies it from B to A. */
export function turnedOf(r: LaneRef): boolean {
  return r.kind === LANE.hop && r.to !== null && r.from.index > r.to.index
}

/* One lane of one system, by what it joins. */
export function keyOf(sysId: number, r: LaneRef): number {
  if (r.kind === LANE.hop && r.to !== null) {
    return laneKey(sysId, r.kind, Math.min(r.from.index, r.to.index), Math.max(r.from.index, r.to.index))
  }
  return laneKey(sysId, r.kind, r.from.index, r.kind === LANE.moon ? r.moon : -1)
}

/* One draw of the systems' craft begins: lanes not drawn for KEEP_DRAWS draws are let go once there are many. */
export function lanesDrawn(): void {
  draws++
  if (lanes.size <= PRUNE_OVER) {
    return
  }
  for (const [key, l] of lanes) {
    if (draws - l.seen > KEEP_DRAWS) {
      lanes.delete(key)
    }
  }
}

/* Every lane is forgotten, as when the universe changes. */
export function forgetLanes(): void {
  lanes.clear()
}

/* A world's ring, as its own picture has it. */
function ringOf(sys: ActiveSystem, p: PlanetSpec): RingSpec | null {
  let held = rings.get(p)
  if (held === undefined) {
    held = { lum: Number.NaN, cls: '', ring: null, ever: ringSpecFor(p, 'gas-giant') !== null }
    rings.set(p, held)
  }
  if (!held.ever || held.lum === sys.light.lum) {
    return held.ring
  }
  held.lum = sys.light.lum
  const { cls } = planetStateFor(p, sys.light)
  if (held.cls !== cls) {
    held.cls = cls
    held.ring = ringSpecFor(p, cls)
  }
  return held.ring
}

/* Takes the discs of a system: its stars', then its worlds' with their rings and the moons' that show. */
export function placeDiscs(state: SceneState, sys: ActiveSystem, stars: readonly End[], planets: readonly PlanetSpec[], zoom: number, t: number): void {
  clearDiscs()
  planetDisc.clear()
  for (const s of stars) {
    addDisc(s.x, s.y, s.r)
  }
  sun = stars[0]?.r ?? 0
  Object.assign(past, stars[1] ?? NONE)
  for (const p of planets) {
    const home = planetPlace(state, sys, p, zoom, t, homeEnd)
    const disc = addDisc(home.x, home.y, home.r)
    planetDisc.set(discKey(p.index, -1), disc)
    const ring = ringOf(sys, p)
    if (ring !== null && ringOut(p) >= RING_HIDES) {
      addRing(disc, ring)
    }
    const paths = moonPathsPx(sys.full, p, zoom, orbits)
    for (let m = 0; m < p.moons.length; m++) {
      if (moonShown(p.moons[m], paths[m], home.r)) {
        const moon = moonPlace(state, sys, p, home, m, zoom, t, moonEnd)
        planetDisc.set(discKey(p.index, m), addDisc(moon.x, moon.y, moon.r))
      }
    }
  }
}

export const discOf = (slot: number, moon: number): number => planetDisc.get(discKey(slot, moon)) ?? -1

/* The ring's radius round a world, as its mark on the map and then as the globe draws it. */
export function ringPx(r: number, zoom: number): number {
  const mark = r + RING_MARK_PAD_PX
  return mark + (RING_REACH * r - mark) * smoothstep((zoom / Z0 - 1) / (DOCK_BLEND - 1))
}

/* A builder lane's far end: a point of the shell `shell` px from the star, toward its world's side of it. */
function shellEnd(into: End, sys: ActiveSystem, from: PlanetSpec, x: number, y: number, starX: number, starY: number, shell: number): End {
  const aim = Math.atan2(y - starY, x - starX) + BUILDER_SPREAD * (2 * hash32(sys.sysId * 7 + from.index, 0) * UNIT - 1)
  into.x = starX + shell * Math.cos(aim)
  into.y = starY + shell * Math.sin(aim)
  into.r = 0
  return into
}

function trueWorld(into: End, p: PlanetSpec, t: number): End {
  planetAnchorInto(into, 0, 0, Z0, p, t)
  into.r = planetRadiusPx(p.radiusEarth)
  return into
}

/* The angle from `a` to `b` round (x, y), the shorter way. */
function sweptAngle(a: End, b: End, x: number, y: number): number {
  const turn = Math.atan2(b.y - y, b.x - x) - Math.atan2(a.y - y, a.x - x)
  return turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI))
}

/* The shares of a trip its rounds take: from the lane laid at Z0 with the worlds' true sizes, which no zoom or drawn size changes. */
function takeShares(l: CraftLane, sys: ActiveSystem, r: LaneRef, first: PlanetSpec, second: PlanetSpec | null, bend: number, low: number, t: number): void {
  const a = trueWorld(trueA, first, t)
  if (second !== null) {
    const b = trueWorld(trueB, second, t)
    layRound(trueLay, a, b, 0, 0, sweptAngle(a, b, 0, 0), bend, low)
  } else {
    const moon = first.moons[r.moon]
    moonAnchorInto(trueB, a.x, a.y, closeMoonPathsPx(sys.full, first, orbits)[r.moon], moon, t)
    trueB.r = moonBasePx(a.r, moon.radiusEarth, first.radiusEarth)
    layLane(trueLay, a, trueB, bend, low)
  }
  l.lay.takeA = trueLay.roundA / trueLay.len
  l.lay.takeB = trueLay.roundB / trueLay.len
}

/* The way round the star `lap` whole turns off the lane's angle, laid as drawn now; the one longest unused makes room. */
function roundOf(l: CraftLane, lap: number): Lay {
  let r: Round | undefined
  let stale: Round | undefined
  for (let k = 0; k < l.rounds.length; k++) {
    const held = l.rounds[k]
    if (held.lap === lap) {
      r = held
    } else if (held.laid < draws && (stale === undefined || held.laid < stale.laid)) {
      stale = held
    }
  }
  if (r === undefined) {
    if (stale === undefined || l.rounds.length < ROUNDS_KEPT) {
      r = { lap, lay: newLay(), laid: -1 }
      l.rounds.push(r)
    } else {
      r = stale
      r.lap = lap
      r.laid = -1
      r.lay.bearA = Number.NaN
      r.lay.bearB = Number.NaN
    }
  }
  if (r.laid !== draws) {
    r.laid = draws
    Object.assign(r.lay.past, past)
    r.lay.sun = sun
    layRound(r.lay, l.a, l.b, l.star.x, l.star.y, l.turn + 2 * Math.PI * lap, HOP_BEND, l.low)
  }
  return r.lay
}

const layOf = (l: CraftLane, lap: number): Lay => (Number.isNaN(l.turn) ? l.lay : roundOf(l, lap))

/* Lays the ends of lane `r` as drawn now, once a draw. */
export function craftLane(state: SceneState, sys: ActiveSystem, r: LaneRef, zoom: number, t: number): CraftLane {
  const key = keyOf(sys.sysId, r)
  let l = lanes.get(key)
  if (l === undefined) {
    l = { key, lay: newLay(), turn: Number.NaN, lap: 0, rounds: [], a: { x: 0, y: 0, r: 0 }, b: { x: 0, y: 0, r: 0 }, star: { x: 0, y: 0 }, low: 0, discs: [-1, -1], shown: 0, winds: new Map(), fade: 1, ways: [], used: 0, seen: -1 }
    lanes.set(key, l)
  }
  if (l.seen === draws) {
    return l
  }
  l.seen = draws
  l.used = 0
  l.shown = 1
  const turned = turnedOf(r)
  const first = turned && r.to !== null ? r.to : r.from
  const second = r.kind !== LANE.hop ? null : turned ? r.from : r.to
  const home = planetPlace(state, sys, first, zoom, t, homeEnd)
  l.discs[0] = discOf(first.index, -1)
  l.discs[1] = -1
  if (r.kind === LANE.shuttle) {
    const ring = ringPx(home.r, zoom)
    l.shown = smoothstep((ring - SHUTTLE_FROM_PX) / (SHUTTLE_FULL_PX - SHUTTLE_FROM_PX))
    layDock(l.lay, home, ring / home.r, SHUTTLE_LOW)
    return l
  }
  const low = ORBIT_LOW + ORBIT_STEP * (key % ORBIT_STEPS)
  if (second !== null) {
    const to = planetPlace(state, sys, second, zoom, t, toEnd)
    l.discs[1] = discOf(second.index, -1)
    Object.assign(l.a, home)
    Object.assign(l.b, to)
    l.star.x = sys.sx
    l.star.y = sys.sy
    l.low = low
    l.turn = carried(l.turn, sweptAngle(home, to, sys.sx, sys.sy))
    l.lap = -Math.round(l.turn / (2 * Math.PI))
    l.lay = roundOf(l, l.lap)
    takeShares(l, sys, r, first, second, HOP_BEND, low, t)
    return l
  }
  let to: End
  let bend = BUILDER_BEND
  if (r.kind === LANE.moon) {
    const moon = moonPlace(state, sys, first, home, r.moon, zoom, t, moonEnd)
    l.discs[1] = discOf(first.index, r.moon)
    l.shown = smoothstep(moonRoomPx(moon.orbit, home.r) / MOON_LANE_FULL_PX)
    to = moon
    bend = MOON_BEND
  } else {
    to = shellEnd(toEnd, sys, first, home.x, home.y, sys.sx, sys.sy, shellRadiusPx(sys, zoom) * BUILDER_DEPTH)
  }
  layLane(l.lay, home, to, bend, low)
  if (r.kind === LANE.builders) {
    /* The builders set out from the yard at the end of the round at their world (sceneYards.ts), so the lane is only what lies past it. */
    l.lay.len = l.lay.mid
    l.lay.takeA = 0
    l.lay.takeB = 0
    return l
  }
  takeShares(l, sys, r, first, null, bend, low, t)
  return l
}

function wayFor(l: CraftLane, lap: number, a: number, b: number, outside: boolean): Way {
  for (let k = 0; k < l.used; k++) {
    if (l.ways[k].lap === lap && l.ways[k].a === a && l.ways[k].b === b && l.ways[k].outside === outside) {
      return l.ways[k].way
    }
  }
  const slot = (l.ways[l.used] ??= { lap: 0, a: 0, b: 0, outside: false, way: newWay() })
  l.used++
  slot.lap = lap
  slot.a = a
  slot.b = b
  slot.outside = outside
  return layWay(slot.way, layOf(l, lap), a, b, outside)
}

/* The way craft `id` (under 0 for a real trip) flies on its trip `trip`, `u` of the way from A to B; `back` when it flies to A. The winding into the far world is picked half way, or sooner where that world's round takes more than half the trip: always before the craft is on it. */
export function wayOf(l: CraftLane, id: number, trip: number, u: number, back: boolean): Way {
  const late = (back ? 1 - u : u) > Math.min(0.5, 1 - (back ? l.lay.takeA : l.lay.takeB))
  let w = l.winds.get(id)
  if (w === undefined || w.trip !== trip) {
    l.winds.delete(id)
    if (l.winds.size >= WINDS_KEPT) {
      l.winds.delete(l.winds.keys().next().value as number)
    }
    w = { trip, lap: l.lap, a: windA(l.lay), b: windB(l.lay), late, outside: passesOutside(l.lay), gone: -1 }
    l.winds.set(id, w)
  } else if (late && !w.late) {
    w.late = true
    if (back) {
      w.a = windA(layOf(l, w.lap))
    } else {
      w.b = windB(layOf(l, w.lap))
    }
  }
  if (id >= 0 && w.gone < 0 && Math.abs(l.turn + 2 * Math.PI * w.lap) > TURN_MOST) {
    w.gone = draws
  }
  l.fade = w.gone < 0 ? 1 : Math.max(0, 1 - (draws - w.gone) / FADE_DRAWS)
  return wayFor(l, w.lap, w.a, w.b, w.outside)
}
