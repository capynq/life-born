import { ART_SCALE } from '../config'
import { GAME_MASS_PER_SUN } from '../systems/star'
import { drawnOrbitRadius, type PlanetSpec } from '../systems'
import { pairKeepsPlanet } from '../systems/pairDisplay'
import { hash32 } from '../sim/rng'
import type { Camera } from './camera'
import { edgeInk, MAP_INK } from './civInk'
import type { Framebuffer } from './framebuffer'
import { moonPathsPx } from './moonLayout'
import { moonAnchorInto, moonVisible, planetAnchorInto, type Point } from './planetGeometry'
import { drawnPlanetPx } from './planetSize'
import { focusDimFor } from './sceneMath'
import { homeSlotOf, ringHabitatInto, ringMarkHabitats, shellOrbitX, skipped } from './sceneSwarms'
import { shellRadiusPx } from './swarmStars'
import type { ActiveSystem, SceneState, SystemRoster } from './sceneState'
import { RING_MARK_PAD_PX } from './homeRingMark.constants'
import { BUILDER_DEPTH, BUILDER_GAP_PX, BUILDER_SPREAD, CONVOY_SHARE, CRAFT_MIN_ALPHA, HOP_BEND, LEG_MIN_PX, LEG_REACH, LEG_TAIL_PX, MIN_SPEED_PX, MOON_BEND, SHUTTLE_MIN_PX } from './sceneTraffic.constants'
import { lanePhase, phaseDrawn } from './trafficPhase'
import { flowDrawn, handover, handoverDrawn, laneKey, type Handover } from './trafficHandover'
import { clearTripMarks, drawTrips, staysNear } from './sceneTrips'
import { addWorld, arc, clearWorlds, craftAt, path, put } from './trafficPath'
import { LANE, lanesOf, type Lane } from './trafficLanes'
import type { CivScene } from './territoryScene'
import type { CraftLeg, SystemCraft } from './trafficTypes'

/* In-system craft in the system view (builders aim at the shell exactly as shellRadiusPx sizes it) (LB-133 step 6; design 2 and 3): each lane's craft fly a curved path between the drawn places of real bodies, a hop of real length on the traffic's world years when one lasts long enough to see, else as a steady flow on the traffic's seconds; both clocks stand while paused. A craft is a pale dart with a warm tail (trafficPath.ts), solid inks that stand out from its people's coloured arcs and orbits (a dithered moving pixel blinks), clipped at every world's edge so it hides none; builders fly in file on one curve from their world to the shell. Each craft's place on its lane comes from (sysId, lane, craft), never Math.random. A launch's leg is a larger vessel on the true heading of its lane. Returns the pixels written. */

const UNIT = 1 / 4294967296
const a: Point = { x: 0, y: 0 }
const b: Point = { x: 0, y: 0 }
const moonOrbits: number[] = []

/* The planets the system view draws round this star now (the close-up's own planets and a pair's lost ones are left out). */
function presentPlanets(state: SceneState, sys: ActiveSystem): PlanetSpec[] {
  return sys.spec.planets.filter((p) => !skipped(state, sys, p) && (sys.pair === null || pairKeepsPlanet(sys.pair, p)))
}

/* The screen speed of a lane's craft in framebuffer pixels a second: its kind's, or its real trip's when that is slower (a slow clock), never under MIN_SPEED_PX. */
function speedOf(civ: CivScene, l: Lane, len: number): number {
  const real = civ.craftPace > 0 ? (len * ART_SCALE * civ.craftPace) / l.years : Infinity
  return Math.max(MIN_SPEED_PX, Math.min(l.speedPx, real)) / ART_SCALE
}

/* The flow lane's key in the handover, the same as its rows' (sceneTrips.ts). */
function flowKey(sysId: number, l: Lane): number {
  if (l.kind === LANE.hop && l.to !== null) {
    return laneKey(sysId, l.kind, Math.min(l.from.index, l.to.index), Math.max(l.from.index, l.to.index))
  }
  return laneKey(sysId, l.kind, l.from.index, l.kind === LANE.moon ? l.moon : -1)
}

function drawLanes(fb: Framebuffer, sys: ActiveSystem, craft: SystemCraft, planets: PlanetSpec[], civ: CivScene, zoom: number, t: number, over = 0): number {
  const shellSlot = homeSlotOf(civ.homeRings.get(sys.id), craft.builderHue)
  const shellX = shellOrbitX(sys.full, sys.light, shellSlot)
  const lanes = lanesOf(craft, planets, sys.mass / GAME_MASS_PER_SUN, shellX)
  let n = 0
  for (let li = 0; li < lanes.length; li++) {
    const l = lanes[li]
    if (over !== 0 && !staysNear(l.kind, l.from.index, over)) {
      continue
    }
    planetAnchorInto(a, sys.sx, sys.sy, zoom, l.from, t)
    const fromPx = drawnPlanetPx(sys.full, l.from, zoom)
    const key = l.kind * 64 + l.from.index * 8 + Math.max(0, l.moon) + (l.to?.index ?? 0) * 512
    let phase = 0
    let h: Handover | null = null
    for (let k = 0; k < l.count; k++) {
      let endB = 1
      let endA = fromPx + 1
      if (l.kind === LANE.hop && l.to !== null) {
        planetAnchorInto(b, sys.sx, sys.sy, zoom, l.to, t)
        arc(a.x, a.y, b.x, b.y, sys.sx, sys.sy, HOP_BEND, false)
        endB = drawnPlanetPx(sys.full, l.to, zoom) + 1
      } else if (l.kind === LANE.moon) {
        const orbit = moonPathsPx(sys.full, l.from, zoom, moonOrbits)[l.moon]
        if (orbit === undefined || !moonVisible(orbit, fromPx)) {
          break
        }
        moonAnchorInto(b, a.x, a.y, orbit, l.from.moons[l.moon], t)
        arc(a.x, a.y, b.x, b.y, sys.sx, sys.sy, MOON_BEND, true)
      } else if (l.kind === LANE.shuttle) {
        const rr = fromPx + RING_MARK_PAD_PX
        const habitats = ringMarkHabitats(craft.ring, rr)
        if (rr < SHUTTLE_MIN_PX || habitats === 0) {
          break
        }
        ringHabitatInto(b, a.x, a.y, rr, craft.ring, (k * 5) % habitats, habitats)
        arc(a.x, a.y, b.x + 0.5, b.y + 0.5, sys.sx, sys.sy, MOON_BEND, true)
        endA = 0
        endB = 0
      } else {
        const r = shellRadiusPx(sys, zoom) * BUILDER_DEPTH
        const ang = Math.atan2(a.y - sys.sy, a.x - sys.sx) + BUILDER_SPREAD * (2 * hash32(sys.sysId * 7 + li, 0) * UNIT - 1)
        arc(a.x, a.y, sys.sx + r * Math.cos(ang), sys.sy + r * Math.sin(ang), sys.sx, sys.sy, HOP_BEND, false)
        endB = 0
      }
      const len = Math.max(1, path.len)
      if (k === 0) {
        phase = lanePhase(sys.sysId * 8192 + key, civ.swarmSpin, speedOf(civ, l, len) / len, hash32(sys.sysId * 97 + key, 0) * UNIT * 2)
        h = handover(flowKey(sys.sysId, l), l.years, civ.tripPace, civ.tripLive && civ.tripSys === sys.sysId, civ.tripYear, phase)
      }
      if (l.kind === LANE.builders && k * BUILDER_GAP_PX > CONVOY_SHARE * len) {
        break
      }
      const lag = l.kind === LANE.builders ? (k * BUILDER_GAP_PX) / len : (2 * k) / l.count + (0.3 * hash32(sys.sysId * 97 + key, k + 1) * UNIT) / l.count
      const trip = phase - lag
      if (h !== null && !flowDrawn(h, trip, lag)) {
        continue
      }
      const u = trip - Math.floor(trip)
      const back = l.both && (Math.floor(trip) & 1) === 1
      n += craftAt(fb, back ? 1 - u : u, back, endA, endB)
    }
  }
  return n
}

/* A launch's vessel on its system's leg: from its world (or the star) out along the heading to the system's edge, a 3 x 3 hull with its people's corners and a trail toward the world it left (an arrival's toward where it came from). */
function drawLeg(fb: Framebuffer, sys: ActiveSystem, leg: CraftLeg, planets: PlanetSpec[], zoom: number, t: number): number {
  const p = leg.slot < 0 ? undefined : planets.find((q) => q.index === leg.slot)
  if (p === undefined) {
    a.x = sys.sx
    a.y = sys.sy
  } else {
    planetAnchorInto(a, sys.sx, sys.sy, zoom, p, t)
  }
  let outer = 0
  for (const q of sys.spec.planets) {
    outer = Math.max(outer, drawnOrbitRadius(q.x) * zoom)
  }
  const reach = Math.max(LEG_MIN_PX, LEG_REACH * outer)
  const ex = sys.sx + leg.dx * reach
  const ey = sys.sy + leg.dy * reach
  const len = Math.hypot(ex - a.x, ey - a.y)
  if (!(len > 0)) {
    return 0
  }
  const hx = a.x + (ex - a.x) * leg.u
  const hy = a.y + (ey - a.y) * leg.u
  const ux = (ex - a.x) / len
  const uy = (ey - a.y) / len
  const away = leg.inbound ? 1 : -1
  const trail = Math.min(LEG_TAIL_PX, leg.inbound ? (1 - leg.u) * len : leg.u * len)
  let n = 0
  for (let k = Math.floor(trail); k >= 3; k--) {
    n += put(fb, hx + away * ux * k, hy + away * uy * k, k > trail / 2 ? MAP_INK.shared : edgeInk(leg.hue))
  }
  const head = leg.probe ? MAP_INK.sharedEdge : MAP_INK.ship
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      n += put(fb, hx + i, hy + j, i !== 0 && j !== 0 ? edgeInk(leg.hue) : head)
    }
  }
  return n
}

/* The craft that keep to the worlds drawn over their star (frontWorlds.ts), once more on top of them: moon hops and the ring's shuttles. */
export function drawTrafficOver(fb: Framebuffer, roster: SystemRoster, camera: Camera, state: SceneState, alpha: number): void {
  const { civ, systemTime: t = 0 } = state
  if (civ === undefined || alpha <= 0) {
    return
  }
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    const craft = civ.craft.get(sys.id)
    const trips = sys.sysId === civ.tripSys && civ.trips.length > 0
    if (!sys.over || (craft === undefined && !trips) || alpha * focusDimFor(sys.id, state.focusStarId) < CRAFT_MIN_ALPHA) {
      continue
    }
    const planets = placePlanets(state, sys, camera.zoom, t)
    if (craft !== undefined) {
      drawLanes(fb, sys, craft, planets, civ, camera.zoom, t, sys.over)
    }
    if (trips) {
      drawTrips(fb, sys, craft, planets, civ, camera.zoom, t, sys.over)
    }
  }
}

function placePlanets(state: SceneState, sys: ActiveSystem, zoom: number, t: number): PlanetSpec[] {
  const planets = presentPlanets(state, sys)
  clearWorlds()
  for (const p of planets) {
    planetAnchorInto(a, sys.sx, sys.sy, zoom, p, t)
    addWorld(a.x, a.y, drawnPlanetPx(sys.full, p, zoom))
  }
  return planets
}

/* Every in-system craft of the roster's systems; after the planets and the home rings, so craft fly in front of the worlds. */
export function drawSystemTraffic(fb: Framebuffer, roster: SystemRoster, camera: Camera, state: SceneState, alpha: number): number {
  const civ = state.civ
  clearTripMarks()
  if (civ === undefined || (civ.craft.size === 0 && civ.craftLegs.length === 0 && civ.trips.length === 0) || alpha <= 0) {
    return 0
  }
  const t = state.systemTime ?? 0
  let n = 0
  phaseDrawn()
  handoverDrawn()
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    const craft = civ.craft.get(sys.id)
    const trips = sys.sysId === civ.tripSys && civ.trips.length > 0
    let legs = false
    for (const leg of civ.craftLegs) {
      legs ||= leg.host === sys.id
    }
    if ((craft === undefined && !legs && !trips) || alpha * focusDimFor(sys.id, state.focusStarId) < CRAFT_MIN_ALPHA) {
      continue
    }
    const planets = placePlanets(state, sys, camera.zoom, t)
    if (craft !== undefined) {
      n += drawLanes(fb, sys, craft, planets, civ, camera.zoom, t)
    }
    if (trips) {
      n += drawTrips(fb, sys, craft, planets, civ, camera.zoom, t)
    }
    for (const leg of civ.craftLegs) {
      if (leg.host === sys.id) {
        n += drawLeg(fb, sys, leg, planets, camera.zoom, t)
      }
    }
  }
  return n
}
