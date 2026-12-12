import { ART_SCALE } from '../config'
import { GAME_MASS_PER_SUN } from '../systems/star'
import { drawnOrbitRadius, type PlanetSpec } from '../systems'
import { pairKeepsPlanet } from '../systems/pairDisplay'
import { hash32 } from '../sim/rng'
import type { Camera } from './camera'
import { edgeInk, MAP_INK } from './civInk'
import { bodyRadiusPx } from './closeup'
import type { Framebuffer } from './framebuffer'
import { moonAnchorInto, moonBoundPx, moonOrbitsBlendPx, moonVisible, planetAnchorInto, planetRadiusPx, type Point } from './planetGeometry'
import { focusDimFor } from './sceneMath'
import { homeSlotOf, ringHabitatInto, ringMarkHabitats, shellOrbitX, shellRadiusPx, skipped } from './sceneSwarms'
import type { ActiveSystem, SceneState, SystemRoster } from './sceneState'
import { RING_MARK_PAD_PX } from './swarmShell.constants'
import { BLINK_PX, BUILDER_DEPTH, BUILDER_GAP_PX, BUILDER_SPREAD, CONVOY_SHARE, CRAFT_INKS, CRAFT_MIN_ALPHA, HOP_BEND, LEG_MIN_PX, LEG_REACH, LEG_TAIL_PX, MIN_SPEED_PX, MOON_BEND, SHUTTLE_MIN_PX } from './sceneTraffic.constants'
import { lanePhase, phaseDrawn } from './trafficPhase'
import { LANE, lanesOf, type Lane } from './trafficLanes'
import type { CivScene } from './territoryScene'
import type { CraftLeg, SystemCraft } from './trafficTypes'

/* In-system craft in the system view (builders aim at the shell exactly as drawSystemSwarms sizes it) (LB-133 step 6; design 2 and 3): each lane's craft fly a curved path between the drawn places of real bodies, a hop of real length on the traffic's world years when one lasts long enough to see, else as a steady flow on the traffic's seconds; both clocks stand while paused. A craft is a solid pale head pixel and a short grey tail, neutral inks that stand out from its people's coloured arcs and orbits (a dithered moving pixel blinks), smaller than any body; builders fly in file on one curve from their world to the shell. Each craft's place on its lane comes from (sysId, lane, craft), never Math.random. A launch's leg is a larger vessel on the true heading of its lane. Returns the pixels written. */

const UNIT = 1 / 4294967296
const a: Point = { x: 0, y: 0 }
const b: Point = { x: 0, y: 0 }
const c: Point = { x: 0, y: 0 }
const moonOrbits: number[] = []

interface Path {
  ax: number
  ay: number
  cx: number
  cy: number
  bx: number
  by: number
  len: number
}

const path: Path = { ax: 0, ay: 0, cx: 0, cy: 0, bx: 0, by: 0, len: 0 }

/* A quadratic arc from A to B whose middle is pushed `bend` of its length to one side: away from the star at (sx, sy), or to the left of A to B when side is set. */
function arc(ax: number, ay: number, bx: number, by: number, sx: number, sy: number, bend: number, side: boolean): void {
  const dx = bx - ax
  const dy = by - ay
  const len = Math.hypot(dx, dy)
  let nx = len > 0 ? -dy / len : 0
  let ny = len > 0 ? dx / len : 0
  const mx = (ax + bx) / 2
  const my = (ay + by) / 2
  if (!side && nx * (mx - sx) + ny * (my - sy) < 0) {
    nx = -nx
    ny = -ny
  }
  path.ax = ax
  path.ay = ay
  path.bx = bx
  path.by = by
  path.cx = mx + nx * bend * len
  path.cy = my + ny * bend * len
  path.len = len
}

function at(u: number, out: Point): Point {
  const v = 1 - u
  out.x = v * v * path.ax + 2 * v * u * path.cx + u * u * path.bx
  out.y = v * v * path.ay + 2 * v * u * path.cy + u * u * path.by
  return out
}

/* A disc no craft pixel is drawn inside (a shuttle rising from its world's face), radius 0 for none. */
const hide = { x: 0, y: 0, r: 0 }

function put(fb: Framebuffer, x: number, y: number, ink: number): number {
  const px = Math.floor(x)
  const py = Math.floor(y)
  if (px < 0 || py < 0 || px >= fb.width || py >= fb.height || (hide.r > 0 && Math.hypot(px + 0.5 - hide.x, py + 0.5 - hide.y) < hide.r)) {
    return 0
  }
  fb.set(px, py, ink)
  return 1
}

/* One craft at u along the path, flying toward B (toward A when `back`): an open chevron (the head pixel and a wing either side of the unlit pixel behind it) and a tail from the pixel behind that, stepping down CRAFT_INKS. Not drawn within `endA` px of A or `endB` px of B, where it would sit on a body: there the body's edge blinks for the first and last BLINK_PX of the trip instead. */
function craftAt(fb: Framebuffer, u: number, back: boolean, endA: number, endB: number): number {
  const len = Math.max(1, path.len)
  const fromA = u * len
  const fromB = (1 - u) * len
  if (fromA < endA || fromB < endB) {
    const atA = fromA < endA
    if ((atA ? endA - fromA : endB - fromB) <= BLINK_PX) {
      at(atA ? endA / len : 1 - endB / len, c)
      return put(fb, c.x, c.y, CRAFT_INKS[1])
    }
    return 0
  }
  let n = 0
  const dir = back ? 1 : -1
  for (let k = CRAFT_INKS.length - 1; k >= 2; k--) {
    const t = u + (dir * k) / len
    if (t > 0 && t < 1 && t * len >= endA && (1 - t) * len >= endB) {
      at(t, c)
      n += put(fb, c.x, c.y, CRAFT_INKS[k])
    }
  }
  at(Math.min(1, Math.max(0, u + (dir * 1.5) / len)), c)
  const bx = c.x
  const by = c.y
  at(u, c)
  const m = Math.hypot(bx - c.x, by - c.y) || 1
  const dx = (bx - c.x) / m
  const dy = (by - c.y) / m
  n += put(fb, c.x + dx - dy, c.y + dy + dx, CRAFT_INKS[1]) + put(fb, c.x + dx + dy, c.y + dy - dx, CRAFT_INKS[1])
  return n + put(fb, c.x, c.y, CRAFT_INKS[0])
}

/* The planets the system view draws round this star now (the close-up's own planets and a pair's lost ones are left out). */
function presentPlanets(state: SceneState, sys: ActiveSystem): PlanetSpec[] {
  return sys.spec.planets.filter((p) => !skipped(state, sys, p) && (sys.pair === null || pairKeepsPlanet(sys.pair, p)))
}

/* The screen speed of a lane's craft in framebuffer pixels a second: its kind's, or its real trip's when that is slower (a slow clock), never under MIN_SPEED_PX. */
function speedOf(civ: CivScene, l: Lane, len: number): number {
  const real = civ.craftPace > 0 ? (len * ART_SCALE * civ.craftPace) / l.years : Infinity
  return Math.max(MIN_SPEED_PX, Math.min(l.speedPx, real)) / ART_SCALE
}

function drawLanes(fb: Framebuffer, sys: ActiveSystem, craft: SystemCraft, planets: PlanetSpec[], civ: CivScene, zoom: number, t: number): number {
  const shellSlot = homeSlotOf(civ.homeRings.get(sys.id), craft.builderHue)
  const shellX = shellOrbitX(sys.full, sys.light, shellSlot)
  const lanes = lanesOf(craft, planets, sys.mass / GAME_MASS_PER_SUN, shellX)
  let n = 0
  for (let li = 0; li < lanes.length; li++) {
    const l = lanes[li]
    planetAnchorInto(a, sys.sx, sys.sy, zoom, l.from, t)
    const fromPx = bodyRadiusPx(planetRadiusPx(l.from.radiusEarth), zoom)
    const key = l.kind * 64 + l.from.index * 8 + Math.max(0, l.moon) + (l.to?.index ?? 0) * 512
    hide.r = 0
    let phase = 0
    for (let k = 0; k < l.count; k++) {
      let endB = 1
      let endA = fromPx + 1
      if (l.kind === LANE.hop && l.to !== null) {
        planetAnchorInto(b, sys.sx, sys.sy, zoom, l.to, t)
        arc(a.x, a.y, b.x, b.y, sys.sx, sys.sy, HOP_BEND, false)
        endB = bodyRadiusPx(planetRadiusPx(l.to.radiusEarth), zoom) + 1
      } else if (l.kind === LANE.moon) {
        const bound = moonBoundPx(sys.full, sys.full.planets.indexOf(l.from), zoom)
        const orbit = moonOrbitsBlendPx(fromPx, l.from, bound, zoom, moonOrbits)[l.moon]
        if (orbit === undefined || !moonVisible(orbit)) {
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
        hide.x = a.x
        hide.y = a.y
        hide.r = fromPx
        endA = 0
        endB = 0
      } else {
        const r = shellRadiusPx(sys, shellSlot, zoom) * BUILDER_DEPTH
        const ang = Math.atan2(a.y - sys.sy, a.x - sys.sx) + BUILDER_SPREAD * (2 * hash32(sys.sysId * 7 + li, 0) * UNIT - 1)
        arc(a.x, a.y, sys.sx + r * Math.cos(ang), sys.sy + r * Math.sin(ang), sys.sx, sys.sy, HOP_BEND, false)
        endB = 0
      }
      const len = Math.max(1, path.len)
      if (k === 0) {
        phase = lanePhase(sys.sysId * 8192 + key, civ.swarmSpin, speedOf(civ, l, len) / len, hash32(sys.sysId * 97 + key, 0) * UNIT * 2)
      }
      if (l.kind === LANE.builders && k * BUILDER_GAP_PX > CONVOY_SHARE * len) {
        break
      }
      const lag = l.kind === LANE.builders ? (k * BUILDER_GAP_PX) / len : (2 * k) / l.count + (0.3 * hash32(sys.sysId * 97 + key, k + 1) * UNIT) / l.count
      const trip = phase - lag
      const u = trip - Math.floor(trip)
      const back = l.both && (Math.floor(trip) & 1) === 1
      n += craftAt(fb, back ? 1 - u : u, back, endA, endB)
    }
  }
  return n
}

/* A launch's vessel on its system's leg: from its world (or the star) out along the heading to the system's edge, a 2 x 2 head and a trail toward the world it left (an arrival's toward where it came from). */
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
  for (let k = Math.floor(trail); k >= 2; k--) {
    n += put(fb, hx + away * ux * k, hy + away * uy * k, k > trail / 2 ? MAP_INK.shared : edgeInk(leg.hue))
  }
  const head = leg.probe ? MAP_INK.sharedEdge : MAP_INK.ship
  n += put(fb, hx, hy, head) + put(fb, hx + 1, hy, head) + put(fb, hx, hy + 1, head) + put(fb, hx + 1, hy + 1, head)
  return n
}

/* Every in-system craft of the roster's systems; after the planets and the home rings, so craft fly in front of the worlds. */
export function drawSystemTraffic(fb: Framebuffer, roster: SystemRoster, camera: Camera, state: SceneState, alpha: number): number {
  const civ = state.civ
  if (civ === undefined || (civ.craft.size === 0 && civ.craftLegs.length === 0) || alpha <= 0) {
    return 0
  }
  const t = state.systemTime ?? 0
  let n = 0
  phaseDrawn()
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    const craft = civ.craft.get(sys.id)
    let legs = false
    for (const leg of civ.craftLegs) {
      legs ||= leg.host === sys.id
    }
    if ((craft === undefined && !legs) || alpha * focusDimFor(sys.id, state.focusStarId) < CRAFT_MIN_ALPHA) {
      continue
    }
    const planets = presentPlanets(state, sys)
    if (craft !== undefined) {
      n += drawLanes(fb, sys, craft, planets, civ, camera.zoom, t)
      hide.r = 0
    }
    for (const leg of civ.craftLegs) {
      if (leg.host === sys.id) {
        n += drawLeg(fb, sys, leg, planets, camera.zoom, t)
      }
    }
  }
  return n
}
