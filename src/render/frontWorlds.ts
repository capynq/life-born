import { drawComets } from './cometDraw'
import { Kind } from '../sim/bodies'
import { ringSpecFor } from '../surface/rings'
import { drawnOrbitRadius, planetStateFor, type PlanetSpec } from '../systems'
import { discPlaceOf, discReachPx } from './birthDisc/discPlace'
import type { StarBehind } from './birthDisc/discCrossing'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { RING_MARK_PAD_PX } from './homeRingMark.constants'
import { moonPathsPx } from './moonLayout'
import { planetAnchorInto, type Point } from './planetGeometry'
import { drawnPlanetPx } from './planetSize'
import { drawSystemFront } from './planetSystem'
import { focusDimFor } from './sceneMath'
import type { ActiveSystem, SceneState, SystemRoster } from './sceneState'
import { globeOnMap, worldReachPx } from './smallWorld'
import { starReachPx } from './starDisc'
import type { BodyView } from './view'
import { shownPlanetPx } from './worldWear/wornSize'

/* A world whose path runs under its star's disc passes in front of it, so a large star hides none, nor a pair's two: such worlds are left out where the others are drawn and drawn once the stars are. */

const at: Point = { x: 0, y: 0 }
const paths: number[] = []

/* How far a world and all that goes with it stands from its middle: its moons' widest path and a ring round it, its own or its people's. */
function familyReachPx({ full, light }: ActiveSystem, p: PlanetSpec, zoom: number): number {
  const px = shownPlanetPx(full, p, zoom)
  return Math.max(discReachPx(discPlaceOf(full, p, zoom)), worldReachPx(px, ringSpecFor(p, planetStateFor(p, light).cls)), px + RING_MARK_PAD_PX + 1, p.moons.length === 0 ? 0 : Math.max(...moonPathsPx(full, p, zoom, paths)) + 1)
}

/* Notes on each drawn system which of its worlds stand over its star now, a bit per slot. A swarm keeps its star clear of them, and a close-up draws its star under its own worlds. */
export function markWorldsOver(roster: SystemRoster, view: BodyView, camera: Camera, state: SceneState, worldSeed: number, swarmed: ReadonlyMap<number, unknown>): void {
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    sys.over = 0
    sys.starPx = 0
    if (view.kind[sys.index] !== Kind.Star || swarmed.has(sys.id)) {
      continue
    }
    const star = starReachPx(view, sys.index, camera.zoom, worldSeed)
    sys.starPx = star
    if (state.close?.starId === sys.id) {
      continue
    }
    for (const p of sys.spec.planets) {
      const reach = star + familyReachPx(sys, p, camera.zoom)
      if (drawnOrbitRadius(p.x * (1 - p.e)) * camera.zoom >= reach) {
        continue
      }
      planetAnchorInto(at, 0, 0, camera.zoom, p, state.systemTime ?? 0)
      if (at.x * at.x + at.y * at.y < reach * reach) {
        sys.over |= 1 << p.index
      }
    }
  }
}

/* A drawn system's star as the discs of its worlds may pass before it. */
function starOf({ sx, sy, starPx = 0 }: ActiveSystem): StarBehind | null {
  return starPx > 0 ? { x: sx, y: sy, r: starPx } : null
}

export function starBehind(roster: SystemRoster, starId: number): StarBehind | null {
  for (let k = 0; k < roster.count; k++) {
    if (roster.slots[k].id === starId) {
      return starOf(roster.slots[k])
    }
  }
  return null
}

/* Their pictures are asked for in their system's turn, nearest first like all others, so the frame's share of them is not spent before the last pass. */
export function askWorldsOver(sys: ActiveSystem, zoom: number, alpha: number, { worldRig, systemTime = 0 }: SceneState): void {
  sys.overRigs?.clear()
  if (worldRig === undefined || !sys.over) {
    return
  }
  sys.overRigs ??= new Map()
  for (const p of sys.spec.planets) {
    if (((sys.over >>> p.index) & 1) === 0 || !globeOnMap(drawnPlanetPx(sys.full, p, zoom), zoom, alpha)) {
      continue
    }
    planetAnchorInto(at, 0, 0, zoom, p, systemTime)
    const far = Math.hypot(at.x, at.y) || 1
    sys.overRigs.set(p.index, worldRig(sys.id, p.index, { x: -at.x / far, y: -at.y / far }, systemTime))
  }
}

export function drawWorldsOver(fb: Framebuffer, roster: SystemRoster, camera: Camera, state: SceneState, alpha: number): void {
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    if (sys.over === undefined || sys.over === 0) {
      continue
    }
    drawSystemFront(fb, sys.sx, sys.sy, camera.zoom, sys.spec, sys.light, state.systemTime ?? 0, alpha * focusDimFor(sys.id, state.focusStarId), {
      emissive: true,
      names: null,
      discs: null,
      visibility: null,
      gapSpec: sys.full,
      skipMask: ~sys.over,
      pair: sys.pair,
      star: starOf(sys),
      rigOf: (planetIndex) => sys.overRigs?.get(planetIndex) ?? null,
    })
    if (state.impacts?.hostId === sys.id) {
      drawComets(fb, sys.sx, sys.sy, camera.zoom, state.impacts.items, alpha * focusDimFor(sys.id, state.focusStarId), state.close?.comet?.key ?? -1, sys.full, sys.over)
    }
  }
}
