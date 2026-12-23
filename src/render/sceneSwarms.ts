import { planetStateFor, type PlanetSpec, type StarLight, type SystemSpec } from '../systems'
import { isHabitable } from '../systems/habitability'
import { pairKeepsPlanet } from '../systems/pairDisplay'
import type { Camera } from './camera'
import { edgeInk, fillInk } from './civInk'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { planetAnchorInto, type Point } from './planetGeometry'
import { drawnPlanetPx } from './planetSize'
import { focusDimFor } from './sceneMath'
import type { ActiveSystem, SceneState, SystemRoster } from './sceneState'
import { RING_MARK_CLEAR_PX, RING_MARK_CLEAR_UNDER_PX, RING_MARK_FLAT, RING_MARK_HABITATS, RING_MARK_PAD_PX } from './homeRingMark.constants'
import type { HomeRing } from './territoryScene'

const TAU = 2 * Math.PI
const anchor: Point = { x: 0, y: 0 }

/* The orbit a builder's lane is timed to: the builder's home world round its own star, else the outermost habitable world, else the middle of the habitable zone. */
export function shellOrbitX(spec: SystemSpec, light: StarLight, homeSlot: number): number {
  let best = -1
  for (const p of spec.planets) {
    if (p.index === homeSlot) {
      return p.x
    }
    if (p.x > best && isHabitable(planetStateFor(p, light))) {
      best = p.x
    }
  }
  return best > 0 ? best : Math.sqrt(light.hzInnerX * light.hzOuterX)
}

/* The slot of the builder's home world: the home ring's world of the builder's hue, -1 for none. */
export function homeSlotOf(rings: readonly HomeRing[] | undefined, hue: number): number {
  for (const ring of rings ?? []) {
    if (ring.hue === hue) {
      return ring.slot
    }
  }
  return -1
}

export function skipped(state: SceneState, sys: ActiveSystem, p: PlanetSpec): boolean {
  const close = state.close
  if (close === undefined || sys.id !== close.starId) {
    return false
  }
  const mask = close.drawnPlanets ?? (close.planetIndex === null ? 0 : 1 << close.planetIndex)
  return ((mask >>> p.index) & 1) === 1
}

/* How many habitat dots a ring mark of radius rr shows, and where the h-th of n sits on it. */
export function ringMarkHabitats(ring: number, rr: number): number {
  return Math.min(RING_MARK_HABITATS, Math.floor(ring * RING_MARK_HABITATS), Math.floor((TAU * Math.min(1, ring) * rr) / 3))
}

export function ringHabitatInto(out: Point, x: number, y: number, rr: number, ring: number, h: number, n: number): Point {
  const t = Math.PI / 2 + (TAU * Math.min(1, ring) * (h + 0.5)) / n
  out.x = Math.floor(x + rr * Math.cos(t))
  out.y = Math.floor(y + rr * Math.sin(t) * RING_MARK_FLAT)
  return out
}

const habitat: Point = { x: 0, y: 0 }

/* The world covers the far half of its ring, and all of it while the world is so small that the near half would hide it. */
function onDisc(px: number, py: number, x: number, y: number, planetPx: number, far: boolean): boolean {
  const small = planetPx < RING_MARK_CLEAR_UNDER_PX
  return (far || small) && Math.hypot(px + 0.5 - x, py + 0.5 - y) < planetPx + (small ? RING_MARK_CLEAR_PX : 0)
}

function drawRingMark(fb: Framebuffer, x: number, y: number, planetPx: number, ring: HomeRing, alpha: number): void {
  const rr = planetPx + RING_MARK_PAD_PX
  const span = TAU * Math.min(1, ring.ring)
  const steps = Math.ceil(span * rr)
  const line = fillInk(ring.hue)
  for (let s = 0; s <= steps; s++) {
    const t = Math.PI / 2 + (span * s) / Math.max(1, steps)
    const sn = Math.sin(t)
    const px = Math.floor(x + rr * Math.cos(t))
    const py = Math.floor(y + rr * sn * RING_MARK_FLAT)
    if (!onDisc(px, py, x, y, planetPx, sn < 0) && alpha > bayer(px, py)) {
      fb.set(px, py, line)
    }
  }
  const habitats = ringMarkHabitats(ring.ring, rr)
  const bright = edgeInk(ring.hue)
  for (let h = 0; h < habitats; h++) {
    const t = Math.PI / 2 + (span * (h + 0.5)) / habitats
    ringHabitatInto(habitat, x, y, rr, ring.ring, h, habitats)
    if (!onDisc(habitat.x, habitat.y, x, y, planetPx, Math.sin(t) < 0)) {
      fb.set(habitat.x, habitat.y, bright)
    }
  }
}

/* A home world's ring in the system view (W5, design 11.3): a thin flat ellipse round the planet in its people's hue, its arc the ring's share, with its habitats as brighter dots; after the planets, never over a small planet's disc; with `over`, only those of worlds drawn over their star (frontWorlds.ts), once more. */
export function drawHomeRings(fb: Framebuffer, roster: SystemRoster, camera: Camera, state: SceneState, alpha: number, over = false): void {
  const civ = state.civ
  if (civ === undefined || civ.homeRings.size === 0 || alpha <= 0) {
    return
  }
  const t = state.systemTime ?? 0
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    const rings = civ.homeRings.get(sys.id)
    if (rings === undefined || (over && !sys.over)) {
      continue
    }
    const a = alpha * focusDimFor(sys.id, state.focusStarId)
    for (const ring of rings) {
      const p = sys.spec.planets.find((planet) => planet.index === ring.slot)
      if (p === undefined || (over && (((sys.over ?? 0) >>> p.index) & 1) === 0) || skipped(state, sys, p) || (sys.pair !== null && !pairKeepsPlanet(sys.pair, p))) {
        continue
      }
      planetAnchorInto(anchor, sys.sx, sys.sy, camera.zoom, p, t)
      drawRingMark(fb, anchor.x, anchor.y, drawnPlanetPx(sys.full, p, camera.zoom), ring, a)
    }
  }
}
