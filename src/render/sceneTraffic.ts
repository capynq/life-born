import { drawnOrbitRadius, type PlanetSpec } from '../systems'
import { pairKeepsPlanet } from '../systems/pairDisplay'
import { GAME_MASS_PER_SUN } from '../systems/star'
import type { Camera } from './camera'
import { bodyRadiusPx } from './closeup'
import { drawCraft, drawOnWay, drawTrailPixel, sternPx, trailPx, type Berth, type Craft } from './craftDraw'
import { forgetLanes, lanesDrawn, placeDiscs, wayOf } from './craftLane'
import { clearCraftMarks, flowMark, legMark } from './craftMarks'
import { lightAt, planetPlace } from './craftPlaces'
import { alongAt, type End } from './craftWay'
import { smoothstep } from './flight'
import { flightOf, flowLane, newFlight, purposeOf, rollOf, rungShare, RUNGS, variedPx } from './flowLane'
import type { Framebuffer } from './framebuffer'
import { pairNowOf, placePair } from './pairNow'
import { focusDimFor } from './sceneMath'
import { homeSlotOf, shellOrbitX } from './sceneSwarms'
import type { ActiveSystem, SceneState, SystemRoster } from './sceneState'
import { FLOW_BURN, LEG_BURN, LEG_GROWS, LEG_MIN_PX, LEG_REACH, LEG_TRAIL_PX } from './sceneTraffic.constants'
import { drawTrips } from './sceneTrips'
import { clearWorks, drawWorks, forgetWorks } from './sceneWorks'
import { berthOn, drawYards, legBerth, NO_LANES, onLeg } from './sceneYards'
import { familyOf, type Family } from './ships/family'
import { shipPx } from './ships/shipSize'
import { forgetShips } from './ships/shipSprite'
import { PURPOSE } from './ships/ships.constants'
import { starDiscs, type StarView } from './starDisc'
import type { CivScene } from './territoryScene'
import { handoverDrawn } from './trafficHandover'
import { LANE, lanesOf, type Lane } from './trafficLanes'
import { phaseDrawn } from './trafficPhase'
import type { CraftLeg, SystemCraft } from './trafficTypes'
import type { Leg, Stand } from './yards/leaveSlip'
import { slipOfRung } from './yards/yardRule'

/* The craft inside a system (LB-133 step 6, LB-141), at every zoom from the system view to the closest globe: each lane's craft fly one way between the drawn places of real bodies (craftLane.ts), on the traffic's seconds, which stand while paused. Drawn once, after the close-up and its worlds, so a craft never ends where another scene takes a world over: it passes behind a world or before it. Builders set out from their people's yard (sceneYards.ts). At a slow clock the watched system's lanes are its real trips instead (sceneTrips.ts), and a launch flies its leg to the system's edge. A system beside the one looked at has its craft drawn as small as it is dim. */

const stars: End[] = []
const starEnds: readonly [End, End] = [{ x: 0, y: 0, r: 0 }, { x: 0, y: 0, r: 0 }]
const legFrom: End = { x: 0, y: 0, r: 0 }
/* The seed of the universe drawn last. */
let universe = Number.NaN
const flight = newFlight()
const berth: Berth = { x: 0, y: 0, over: 1, share: 0, slip: 1 }
const stand: Stand = { x: 0, y: 0, a: 0 }
const straight: Leg = { x: 0, y: 0, ux: 0, uy: 0, len: 0 }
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

function drawFlow(fb: Framebuffer, state: SceneState, sys: ActiveSystem, c: SystemCraft, lanes: readonly Lane[], civ: CivScene, v: TrafficView, t: number, alpha: number): number {
  const { zoom } = v.camera
  const people = c.civ < 0 ? null : familyOf(v.seed, c.civ, c.hue)
  const builders = c.builderCiv < 0 ? null : familyOf(v.seed, c.builderCiv, c.builderHue)
  let n = 0
  for (const l of lanes) {
    const family: Family | null = l.kind === LANE.builders ? builders : people
    const f = flowLane(state, sys, l, civ, zoom, t)
    const { lane } = f
    if (family === null || lane.shown <= 0) {
      continue
    }
    craft.family = family
    craft.light = lightAt(sys, lane.lay.a)
    craft.burn = FLOW_BURN
    for (let k = 0; k < l.count; k++) {
      for (let i = 0; i < RUNGS; i++) {
        const share = rungShare(f, i)
        if (share <= 0) {
          break
        }
        const { id, own, number, u, back, drawn } = flightOf(f, k, i, flight)
        if (!drawn) {
          continue
        }
        const roll = rollOf(own, number)
        craft.purpose = purposeOf(l.kind, c.hops, roll)
        craft.len = variedPx(craft.purpose, zoom, roll) * lane.shown * alpha
        const way = wayOf(lane, id, number, u, back)
        if (lane.fade <= 0) {
          continue
        }
        craft.len *= lane.fade * share
        n += drawOnWay(fb, way, lane.lay, alongAt(way, lane.lay, u, false), back, craft, lane.discs, flowMark(lane.key, id), l.kind === LANE.builders ? berthOn(lane, slipOfRung(i), zoom, back, berth) : null)
      }
    }
  }
  return n
}

/* A real launch on its system's leg: straight out along its true heading from behind its world (or the star) to the system's edge at an even speed, or in the same way back; from a slip it starts at rest and gathers speed. A colony ship is the people's own; a probe goes in its smallest hull. */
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
    if (q.wide !== true || q === p) {
      outer = Math.max(outer, drawnOrbitRadius(q.x) * zoom)
    }
  }
  const reach = Math.max(LEG_MIN_PX, LEG_REACH * outer)
  const dx = sys.sx + leg.dx * reach - legFrom.x
  const dy = sys.sy + leg.dy * reach - legFrom.y
  const len = Math.hypot(dx, dy)
  if (!(len > 0)) {
    return 0
  }
  straight.x = legFrom.x
  straight.y = legFrom.y
  straight.ux = dx / len
  straight.uy = dy / len
  straight.len = len
  const big = legBerth(sys.sysId, leg, straight)
  const u = leg.u * (1 - (big?.share ?? 0) * (1 - leg.u))
  const d = len * u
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
      onLeg(big, straight, s / len, stand)
      n += drawTrailPixel(fb, stand.x, stand.y, k / trail)
    }
  }
  onLeg(big, straight, u, stand)
  if (big !== null) {
    craft.len *= 1 - big.share * (1 - smoothstep(leg.u / LEG_GROWS))
  }
  legMark(leg, sys.sysId, stand.x, stand.y, craft.len)
  return n + drawCraft(fb, craft, stand.x, stand.y, stand.a + (leg.inbound ? Math.PI : 0), false)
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
  clearWorks()
  if (v.seed !== universe) {
    universe = v.seed
    forgetLanes()
    forgetShips()
    forgetWorks()
  }
  if (civ === undefined || (civ.craft.size === 0 && civ.craftLegs.length === 0 && civ.trips.length === 0 && civ.stations.size === 0 && civ.guards.size === 0 && civ.yards.size === 0 && civ.sights.size === 0) || v.alpha <= 0) {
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
    const works = civ.stations.has(sys.sysId) || civ.guards.has(sys.sysId) || civ.sights.has(sys.sysId)
    const yards = civ.yards.has(sys.sysId)
    if (own === undefined && !legs && !trips && !works && !yards) {
      continue
    }
    const alpha = v.alpha * focusDimFor(sys.id, state.focusStarId)
    const { pair } = sys
    const planets = pair === null ? sys.spec.planets : sys.spec.planets.filter((p) => pairKeepsPlanet(pair, p))
    placeDiscs(state, sys, starsOf(sys, v, t), planets, v.camera.zoom, t)
    const lanes = own === undefined ? NO_LANES : lanesOf(own, planets, sys.mass / GAME_MASS_PER_SUN, shellOrbitX(sys.full, sys.light, homeSlotOf(civ.homeRings.get(sys.id), own.builderHue)))
    if (yards) {
      n += drawYards(fb, state, sys, civ, { seed: v.seed, zoom: v.camera.zoom, alpha, t, planets, lanes })
    }
    if (own !== undefined) {
      n += drawFlow(fb, state, sys, own, lanes, civ, v, t, alpha)
    }
    if (trips) {
      n += drawTrips(fb, state, sys, planets, civ, v.seed, v.camera.zoom, t, alpha)
    }
    if (works) {
      n += drawWorks(fb, state, sys, civ, { seed: v.seed, zoom: v.camera.zoom, alpha, t, planets })
    }
    for (const leg of civ.craftLegs) {
      if (leg.host === sys.id) {
        n += drawLeg(fb, state, sys, leg, planets, v, t, alpha)
      }
    }
  }
  return n
}
