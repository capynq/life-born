import { ART_SCALE } from '../config'
import { hash32 } from '../sim/rng'
import { drawnOrbitRadius, type PlanetSpec } from '../systems'
import { pairKeepsPlanet } from '../systems/pairDisplay'
import { GAME_MASS_PER_SUN } from '../systems/star'
import type { Camera } from './camera'
import { bodyRadiusPx } from './closeup'
import { drawCraft, drawOnWay, drawTrailPixel, sternPx, trailPx, type Craft } from './craftDraw'
import { craftLane, discOf, forgetLanes, lanesDrawn, placeDiscs, ringPx, turnedOf, wayOf } from './craftLane'
import { clearCraftMarks, flowMark } from './craftMarks'
import { planetPlace, viewTurnOf } from './craftPlaces'
import { alongAt, type End } from './craftWay'
import { smoothstep } from './flight'
import type { Framebuffer } from './framebuffer'
import { pairNowOf, placePair } from './pairNow'
import { focusDimFor } from './sceneMath'
import { homeSlotOf, shellOrbitX } from './sceneSwarms'
import type { ActiveSystem, SceneState, SystemRoster } from './sceneState'
import { FLOW_BURN, GAP_PX, JITTER, LEG_BURN, LEG_MIN_PX, LEG_REACH, LEG_TRAIL_PX, MIN_SPEED_PX, MOST_LEVELS, SIZE_VARIES } from './sceneTraffic.constants'
import { drawTrips } from './sceneTrips'
import { familyOf, type Family } from './ships/family'
import { shipPx, speedGain } from './ships/shipSize'
import { forgetShips } from './ships/shipSprite'
import { PURPOSE } from './ships/ships.constants'
import { starDiscs, type StarView } from './starDisc'
import { forgetStations } from './stations/drawStations'
import { clearSeats, drawSeat, type StationSeat } from './stations/stationHomes'
import type { CivScene } from './territoryScene'
import { flowDrawn, handover, handoverDrawn } from './trafficHandover'
import { LANE, lanesOf, type Lane } from './trafficLanes'
import { lanePhase, phaseDrawn } from './trafficPhase'
import type { CraftLeg, SystemCraft } from './trafficTypes'
import { rungOffset } from './worldTraffic'

/* The craft inside a system (LB-133 step 6, LB-141), at every zoom from the system view to the closest globe: each lane's craft fly one way between the drawn places of real bodies (craftLane.ts), on the traffic's seconds, which stand while paused. Drawn once, after the close-up and its worlds, so a craft never ends where another scene takes a world over: it passes behind a world or before it. Each craft's place on its lane comes from (system, lane, craft) and what it is from the trip it is on, never Math.random. At a slow clock the watched system's lanes are its real trips instead (sceneTrips.ts), and a launch flies its leg to the system's edge. A system beside the one looked at has its craft drawn as small as it is dim. */

const UNIT = 1 / 4294967296
const stars: End[] = []
const starEnds: readonly [End, End] = [{ x: 0, y: 0, r: 0 }, { x: 0, y: 0, r: 0 }]
const legFrom: End = { x: 0, y: 0, r: 0 }
const seatAt: End = { x: 0, y: 0, r: 0 }
/* The seed of the universe drawn last. */
let universe = Number.NaN
const craft: Craft = { purpose: 0, family: familyOf(0, 0, 0), len: 0, light: 0, burn: 0 }

/* What a draw of the craft reads. */
export interface TrafficView {
  roster: SystemRoster
  camera: Pick<Camera, 'zoom'>
  view: StarView
  /* The world's seed, which the peoples' ships are made from. */
  seed: number
  /* How far the craft have come in, 0 to 1. */
  alpha: number
}

/* The screen speed of a lane's craft in framebuffer pixels a second on the map: its kind's, or its real trip's when that is slower (a slow clock), never under MIN_SPEED_PX. */
function speedOf(civ: CivScene, l: Lane, len: number): number {
  const real = civ.craftPace > 0 ? (len * ART_SCALE * civ.craftPace) / l.years : Infinity
  return Math.max(MIN_SPEED_PX, Math.min(l.speedPx, real)) / ART_SCALE
}

/* What flies a trip of a lane: builders with a freighter of parts among them; to a moon mostly shuttles; between worlds freighters and miners, and liners once a people reaches every world. */
function purposeOf(lane: number, hops: number, roll: number): number {
  const r = roll % 10
  if (lane === LANE.shuttle) {
    return PURPOSE.shuttle
  }
  if (lane === LANE.builders) {
    return r < 3 ? PURPOSE.freighter : PURPOSE.builder
  }
  if (lane === LANE.moon) {
    return r < 5 ? PURPOSE.shuttle : r < 8 ? PURPOSE.freighter : PURPOSE.miner
  }
  return hops >= 2 && r < 3 ? PURPOSE.liner : r < 5 ? PURPOSE.miner : PURPOSE.freighter
}

/* The share of its size a craft of rung `i` has on a lane `lenPx` long that carries `base` craft on the map: the first is always there, each level after it grows in as the lane gains room for it. */
function rungShare(i: number, lenPx: number, base: number): number {
  return i === 0 ? 1 : smoothstep(lenPx / (GAP_PX * base * 2 ** (31 - Math.clz32(i))) - 1)
}

function lightAt(sys: ActiveSystem, p: End): number {
  return Math.atan2(sys.sy - p.y, sys.sx - p.x)
}

function drawFlow(fb: Framebuffer, state: SceneState, sys: ActiveSystem, c: SystemCraft, planets: readonly PlanetSpec[], civ: CivScene, v: TrafficView, t: number, alpha: number): number {
  const { zoom } = v.camera
  const shellX = shellOrbitX(sys.full, sys.light, homeSlotOf(civ.homeRings.get(sys.id), c.builderHue))
  const live = civ.tripLive && civ.tripSys === sys.sysId
  const people = c.civ < 0 ? null : familyOf(v.seed, c.civ, c.hue)
  const builders = c.builderCiv < 0 ? null : familyOf(v.seed, c.builderCiv, c.builderHue)
  let n = 0
  for (const l of lanesOf(c, planets, sys.mass / GAME_MASS_PER_SUN, shellX)) {
    const family: Family | null = l.kind === LANE.builders ? builders : people
    const lane = craftLane(state, sys, l, zoom, t)
    const { len } = lane.lay
    const salt = hash32(sys.sysId * 97 + l.kind * 8 + Math.max(0, l.moon), l.from.index * 8 + (l.to?.index ?? 0))
    const phase = lanePhase(lane.key, civ.swarmSpin, (speedOf(civ, l, len) * speedGain(zoom)) / len, salt * UNIT * 2)
    const h = handover(lane.key, l.years, civ.tripPace, live, civ.tripYear, phase)
    if (family === null || lane.shown <= 0) {
      continue
    }
    craft.family = family
    craft.light = lightAt(sys, lane.lay.a)
    craft.burn = FLOW_BURN
    const turned = turnedOf(l)
    const rungs = 1 << MOST_LEVELS
    const span = l.both ? 2 : 1
    for (let k = 0; k < l.count; k++) {
      for (let i = 0; i < rungs; i++) {
        const share = rungShare(i, len, l.count)
        if (share <= 0) {
          break
        }
        const id = k * rungs + i
        const own = hash32(salt, id)
        const gap = i === 0 ? 1 : 1 / 2 ** (32 - Math.clz32(i))
        const lag = (span * (k + rungOffset(i, rungs) + JITTER * gap * own * UNIT)) / l.count
        const trip = phase - lag
        if (!flowDrawn(h, trip, lag)) {
          continue
        }
        const number = Math.floor(trip)
        const back = (l.both && (number & 1) !== 0) !== turned
        const u = back ? 1 - trip + number : trip - number
        const roll = hash32(own, number)
        craft.purpose = purposeOf(l.kind, c.hops, roll)
        craft.len = shipPx(craft.purpose, zoom) * (1 + SIZE_VARIES * (2 * hash32(roll, 1) * UNIT - 1)) * share * lane.shown * alpha
        const way = wayOf(lane, id, number, u, back)
        if (lane.fade > 0) {
          craft.len *= lane.fade
          n += drawOnWay(fb, way, lane.lay, alongAt(way, lane.lay, u, false), back, craft, lane.discs, flowMark(lane.key, id))
        }
      }
    }
  }
  return n
}

/* A real launch on its system's leg: straight out along its true heading from behind its world (or the star) to the system's edge at an even speed, or in the same way back. A colony ship is the people's own; a probe goes in its smallest hull. */
function drawLeg(fb: Framebuffer, state: SceneState, sys: ActiveSystem, leg: CraftLeg, planets: readonly PlanetSpec[], v: TrafficView, t: number, alpha: number): number {
  const { zoom } = v.camera
  let p: PlanetSpec | undefined
  for (const q of planets) {
    if (q.index === leg.slot) {
      p = q
    }
  }
  if (p === undefined) {
    legFrom.x = sys.sx
    legFrom.y = sys.sy
  } else {
    planetPlace(state, sys, p, zoom, t, legFrom)
  }
  let outer = 0
  for (const q of sys.spec.planets) {
    outer = Math.max(outer, drawnOrbitRadius(q.x) * zoom)
  }
  const reach = Math.max(LEG_MIN_PX, LEG_REACH * outer)
  const dx = sys.sx + leg.dx * reach - legFrom.x
  const dy = sys.sy + leg.dy * reach - legFrom.y
  const len = Math.hypot(dx, dy)
  if (!(len > 0)) {
    return 0
  }
  const d = len * leg.u
  const ux = dx / len
  const uy = dy / len
  craft.purpose = leg.probe ? PURPOSE.shuttle : PURPOSE.colony
  craft.family = familyOf(v.seed, leg.civ, leg.hue)
  craft.len = shipPx(craft.purpose, zoom) * alpha
  craft.light = lightAt(sys, legFrom)
  craft.burn = LEG_BURN
  const trail = trailPx(craft.len, LEG_TRAIL_PX)
  let n = 0
  for (let k = trail - 1; k >= 0; k--) {
    const s = d + (leg.inbound ? 1 : -1) * (sternPx(craft.len) + k)
    if (s > 0 && s < len) {
      n += drawTrailPixel(fb, legFrom.x + ux * s, legFrom.y + uy * s, k / trail)
    }
  }
  return n + drawCraft(fb, craft, legFrom.x + ux * d, legFrom.y + uy * d, Math.atan2(uy, ux) + (leg.inbound ? Math.PI : 0), false)
}

/* The stations over a people's seat, and the ferries between them and its ground (LB-143). */
function drawOverSeat(fb: Framebuffer, state: SceneState, sys: ActiveSystem, seat: StationSeat, planets: readonly PlanetSpec[], civ: CivScene, v: TrafficView, t: number, alpha: number): number {
  const p = planets.find((q) => q.index === seat.slot)
  if (p === undefined) {
    return 0
  }
  const { zoom } = v.camera
  const at = planetPlace(state, sys, p, zoom, t, seatAt)
  return drawSeat(fb, seat, { seed: v.seed, sysId: sys.sysId, at, disc: discOf(seat.slot, -1), light: lightAt(sys, at), zoom, alpha, ringReach: ringPx(at.r, zoom) / at.r, clock: civ.stationClock, time: t, turned: viewTurnOf(state, sys, seat.slot), rig: civ.rigAt(sys.id, seat.slot) })
}

function starAt(k: 0 | 1, x: number, y: number, r: number): void {
  const s = starEnds[k]
  s.x = x
  s.y = y
  s.r = r
  stars.push(s)
}

/* The star's disc, or both of a pair. */
function starsOf(sys: ActiveSystem, v: TrafficView, t: number): readonly End[] {
  const { zoom } = v.camera
  stars.length = 0
  const now = sys.pair === null ? null : pairNowOf(v.view, sys.index, sys.id, zoom, v.seed, t)
  if (now !== null && placePair(now, v.view, sys.index, zoom, v.seed)) {
    const { places, discs } = now
    const x = sys.sx - places.cx * zoom
    const y = sys.sy - places.cy * zoom
    starAt(0, x + places.ax * zoom, y + places.ay * zoom, bodyRadiusPx(discs.a, zoom))
    starAt(1, x + places.bx * zoom, y + places.by * zoom, bodyRadiusPx(discs.b, zoom))
  } else {
    starAt(0, sys.sx, sys.sy, bodyRadiusPx(starDiscs(v.view, sys.index, zoom, v.seed, sys.pair).a, zoom))
  }
  return stars
}

function hasLeg(legs: readonly CraftLeg[], host: number): boolean {
  for (let k = 0; k < legs.length; k++) {
    if (legs[k].host === host) {
      return true
    }
  }
  return false
}

/* Every craft of the roster's systems. Returns the pixels written. */
export function drawSystemTraffic(fb: Framebuffer, state: SceneState, v: TrafficView): number {
  const { civ } = state
  clearCraftMarks()
  clearSeats()
  if (v.seed !== universe) {
    universe = v.seed
    forgetLanes()
    forgetShips()
    forgetStations()
  }
  if (civ === undefined || (civ.craft.size === 0 && civ.craftLegs.length === 0 && civ.trips.length === 0 && civ.stations.size === 0) || v.alpha <= 0) {
    return 0
  }
  const t = state.systemTime ?? 0
  let n = 0
  phaseDrawn()
  handoverDrawn()
  lanesDrawn()
  for (let k = 0; k < v.roster.count; k++) {
    const sys = v.roster.slots[k]
    const own = civ.craft.get(sys.id)
    const trips = sys.sysId === civ.tripSys && civ.trips.length > 0
    const legs = hasLeg(civ.craftLegs, sys.id)
    const seats = civ.stations.get(sys.sysId)
    if (own === undefined && !legs && !trips && seats === undefined) {
      continue
    }
    const alpha = v.alpha * focusDimFor(sys.id, state.focusStarId)
    const { pair } = sys
    const planets = pair === null ? sys.spec.planets : sys.spec.planets.filter((p) => pairKeepsPlanet(pair, p))
    placeDiscs(state, sys, starsOf(sys, v, t), planets, v.camera.zoom, t)
    if (own !== undefined) {
      n += drawFlow(fb, state, sys, own, planets, civ, v, t, alpha)
    }
    if (trips) {
      n += drawTrips(fb, state, sys, planets, civ, v.seed, v.camera.zoom, t, alpha)
    }
    for (const seat of seats ?? []) {
      n += drawOverSeat(fb, state, sys, seat, planets, civ, v, t, alpha)
    }
    for (const leg of civ.craftLegs) {
      if (leg.host === sys.id) {
        n += drawLeg(fb, state, sys, leg, planets, v, t, alpha)
      }
    }
  }
  return n
}
