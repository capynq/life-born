import { drawnOrbitRadius, planetStateFor, type PlanetSpec, type StarLight, type SystemSpec } from '../systems'
import { isHabitable } from '../systems/habitability'
import { pairKeepsPlanet } from '../systems/pairDisplay'
import type { Camera } from './camera'
import { edgeInk, fillInk } from './civInk'
import { bodyRadiusPx } from './closeup'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { planetAnchorInto, planetRadiusPx, type Point } from './planetGeometry'
import { focusDimFor } from './sceneMath'
import type { ActiveSystem, SceneState, SystemRoster } from './sceneState'
import { drawSwarmShell, type ShellLook } from './swarmShell'
import { RING_MARK_FLAT, RING_MARK_HABITATS, RING_MARK_PAD_PX, SHELL_MIN_PX, SHELL_ORBIT_SCALE } from './swarmShell.constants'
import type { DiscSwarm } from './swarmDisc'
import type { CivScene, HomeRing } from './territoryScene'

const TAU = 2 * Math.PI
const shell: ShellLook = { swarm: 0, hue: -1, seed: 0, spin: 0 }
const anchor: Point = { x: 0, y: 0 }

/* The orbit the shell is sized from: the builder's home world round its own star, else the outermost habitable world, else the middle of the habitable zone. */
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

/* The slot a shell is sized from: the home ring's world of the builder's hue, -1 for none. */
export function homeSlotOf(rings: readonly HomeRing[] | undefined, hue: number): number {
  for (const ring of rings ?? []) {
    if (ring.hue === hue) {
      return ring.slot
    }
  }
  return -1
}

/* The collector shells of the swarmed stars in the system view (W5): before the planets, so a world passing in front stays on top; the star itself is drawn over its shell later. Returns the dots written. */
export function drawSystemSwarms(fb: Framebuffer, roster: SystemRoster, camera: Camera, state: SceneState, alpha: number): number {
  const civ = state.civ
  if (civ === undefined || civ.swarms.size === 0 || alpha <= 0) {
    return 0
  }
  let dots = 0
  for (let k = 0; k < roster.count; k++) {
    const sys: ActiveSystem = roster.slots[k]
    const look = civ.swarms.get(sys.id)
    if (look === undefined || !(look.swarm > 0)) {
      continue
    }
    shell.swarm = look.swarm
    shell.hue = look.civ < 0 ? -1 : (civ.swarmHue.get(look.civ) ?? -1)
    shell.seed = sys.sysId
    shell.spin = civ.swarmSpin
    const home = look.civ < 0 ? -1 : homeSlotOf(civ.homeRings.get(sys.id), shell.hue)
    const r = shellRadiusPx(sys, home, camera.zoom)
    dots += drawSwarmShell(fb, sys.sx, sys.sy, r, shell, alpha * focusDimFor(sys.id, state.focusStarId))
  }
  return dots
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

/* The shell's radius on screen round a swarmed star: SHELL_ORBIT_SCALE x the drawn orbit it is sized from, never inside SHELL_MIN_PX. */
export function shellRadiusPx(sys: Pick<ActiveSystem, 'full' | 'light'>, homeSlot: number, zoom: number): number {
  return Math.max(SHELL_MIN_PX, SHELL_ORBIT_SCALE * drawnOrbitRadius(shellOrbitX(sys.full, sys.light, homeSlot)) * zoom)
}

const habitat: Point = { x: 0, y: 0 }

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
    const behind = sn < 0 && Math.hypot(px + 0.5 - x, py + 0.5 - y) < planetPx
    if (!behind && alpha > bayer(px, py)) {
      fb.set(px, py, line)
    }
  }
  const habitats = ringMarkHabitats(ring.ring, rr)
  const bright = edgeInk(ring.hue)
  for (let h = 0; h < habitats; h++) {
    const t = Math.PI / 2 + (span * (h + 0.5)) / habitats
    ringHabitatInto(habitat, x, y, rr, ring.ring, h, habitats)
    if (!(Math.sin(t) < 0 && Math.hypot(habitat.x + 0.5 - x, habitat.y + 0.5 - y) < planetPx)) {
      fb.set(habitat.x, habitat.y, bright)
    }
  }
}

/* A home world's ring in the system view (W5, design 11.3): a thin flat ellipse round the planet in its people's hue, its arc the ring's share, with its habitats as brighter dots; after the planets, hidden behind the planet's disc. */
export function drawHomeRings(fb: Framebuffer, roster: SystemRoster, camera: Camera, state: SceneState, alpha: number): void {
  const civ = state.civ
  if (civ === undefined || civ.homeRings.size === 0 || alpha <= 0) {
    return
  }
  const t = state.systemTime ?? 0
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    const rings = civ.homeRings.get(sys.id)
    if (rings === undefined) {
      continue
    }
    const a = alpha * focusDimFor(sys.id, state.focusStarId)
    for (const ring of rings) {
      const p = sys.spec.planets.find((planet) => planet.index === ring.slot)
      if (p === undefined || skipped(state, sys, p) || (sys.pair !== null && !pairKeepsPlanet(sys.pair, p))) {
        continue
      }
      planetAnchorInto(anchor, sys.sx, sys.sy, camera.zoom, p, t)
      drawRingMark(fb, anchor.x, anchor.y, bodyRadiusPx(planetRadiusPx(p.radiusEarth), camera.zoom), ring, a)
    }
  }
}

/* The swarm round the star a close-up is built on, for its disc and its sun in a world's sky; null for none. */
export function discSwarmOf(civ: CivScene | undefined, starId: number): DiscSwarm | null {
  const look = civ?.swarms.get(starId)
  return civ === undefined || look === undefined || !(look.swarm > 0) ? null : { swarm: look.swarm, seed: starId, spin: civ.swarmSpin }
}
