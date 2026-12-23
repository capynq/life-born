import { Flag, Kind } from '../sim/bodies'
import { systemViewAlpha, type Camera } from './camera'
import { ART_SCALE } from '../config'
import { moonPathsPx } from './moonLayout'
import { MOON_DOT_PX, moonAnchorInto, moonDrawPx, moonVisible, planetAnchorInto, planetRadiusPx, type Point } from './planets'
import { drawnPlanetPx } from './planetSize'
import { LAYER_NEIGHBOUR } from './lod'
import { systemCollectRadiusPx } from './sceneMath'
import { bodyDiscPx, starReachPx } from './starDisc'
import { lodGrow } from './closeup'
import { hostsSystem, slotStatus, systemOfStar } from '../systems'
import type { ImpactDrawSet } from './impactTypes'

export interface PickView {
  count: number
  id: ArrayLike<number>
  kind: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  radius: ArrayLike<number>
  flags?: ArrayLike<number>
  mass?: ArrayLike<number>
  age?: ArrayLike<number>
  life?: ArrayLike<number>
  pairStage?: ArrayLike<number>
  pairMassA?: ArrayLike<number>
  pairMassB?: ArrayLike<number>
  pairSep?: ArrayLike<number>
  sysId?: ArrayLike<number>
  sysMask?: ArrayLike<number>
  sysCut?: ArrayLike<number>
  sysForming?: ArrayLike<number>
  selectGas?: boolean
  rogueIdx?: ArrayLike<number>
  /* The bodies the last frame left to a galaxy's paint: what is not seen is not picked. */
  hidden?: ReadonlySet<number>
  /* The plates drawn round the swarmed stars, by body id: `px` is their radius on screen. */
  plates?: ReadonlyMap<number, { px?: number }>
}

export type PickHit =
  | { kind: 'body'; index: number }
  | { kind: 'planet'; starIndex: number; starId: number; planetIndex: number }
  | { kind: 'moon'; starIndex: number; starId: number; planetIndex: number; moonIndex: number }
  | { kind: 'comet'; starIndex: number; starId: number; planetIndex: number; key: number }

const moonOrbitScratch: number[] = []
const PICK_RADIUS_PAD_PX = 2
const STAR_PICK_PAD_PX = 3
/* No star or pair is reached from farther than this up to Z0, its orbit aside. */
const STAR_PICK_BOUND_PX = 48
const MIN_BODY_PICK_PX = 6
const SYSTEM_PICK_MIN_ALPHA = 0.5
const PLANET_HIT_MIN_CSS = 12
const PLANET_HIT_MIN_TOUCH_CSS = 20
const PLANET_HIT_PAD_CSS = 9
const MOON_CORE_SHARE = 0.5
const COMET_HEAD_PX = 2
const COMET_PICK_SHOWN = 0.5

export function planetHitReachPx(drawnPx: number, touch: boolean): number {
  const minCss = touch ? PLANET_HIT_MIN_TOUCH_CSS : PLANET_HIT_MIN_CSS
  return Math.max(drawnPx * ART_SCALE + PLANET_HIT_PAD_CSS, minCss) / ART_SCALE
}

function priorityOf(kind: number): number {
  switch (kind) {
    case Kind.Star:
    case Kind.BlackHole:
    case Kind.WhiteDwarf:
    case Kind.NeutronStar:
      return 2
    case Kind.Planet:
    case Kind.Comet:
      return 1
    case Kind.Dust:
      return 0
    default:
      return -1
  }
}

function bodyReachPx(view: PickView, i: number, zoom: number, worldSeed: number): number {
  const kind = view.kind[i]
  if (kind === Kind.Star) {
    return starReachPx(view, i, zoom, worldSeed) + STAR_PICK_PAD_PX
  }
  const disc = bodyDiscPx(view, i, zoom, worldSeed)
  const lost = kind === Kind.Planet && ((view.flags?.[i] ?? 0) & Flag.Rogue) !== 0
  const reach = kind === Kind.BlackHole || lost ? disc : Math.max(disc, view.radius[i] * zoom)
  return Math.max(MIN_BODY_PICK_PX, reach + PICK_RADIUS_PAD_PX)
}

export function pickBody(view: PickView, camera: Camera, sx: number, sy: number, worldSeed: number): number {
  let best = -1
  let bestPriority = -1
  let bestDistance = Number.POSITIVE_INFINITY
  for (let i = 0; i < view.count; i++) {
    const priority = priorityOf(view.kind[i])
    if (priority < 0 || (view.kind[i] === Kind.Dust && view.selectGas !== true) || view.hidden?.has(view.id[i]) === true) {
      continue
    }
    const distance = Math.hypot(camera.worldToScreenX(view.x[i]) - sx, camera.worldToScreenY(view.y[i]) - sy)
    if (view.kind[i] === Kind.Star && distance > STAR_PICK_BOUND_PX * lodGrow(camera.zoom) + (view.pairSep?.[i] ?? 0) * camera.zoom) {
      continue
    }
    if (distance > bodyReachPx(view, i, camera.zoom, worldSeed)) {
      continue
    }
    const wins =
      best < 0 ||
      priority > bestPriority ||
      (priority === bestPriority && (distance < bestDistance || (distance === bestDistance && view.id[i] < view.id[best])))
    if (wins) {
      best = i
      bestPriority = priority
      bestDistance = distance
    }
  }
  return best
}

export interface CloseHitActor {
  layer: number
  sx: number
  sy: number
  r: number
  planetIndex: number
  moonIndex: number | null
  /* 0 for a moon that is not drawn. */
  alpha?: number
}

export interface CloseHitSun {
  x: number
  y: number
  radius: number
  id: number
  alpha?: number
  plates?: { x: number; y: number; r: number }
}

export interface CloseHitScene {
  starId: number
  planetIndex: number | null
  actors: readonly CloseHitActor[]
  suns?: readonly CloseHitSun[]
  self?: { cx: number; cy: number; r: number; plates?: number }
}

/* At the family and close stops the close-up scene draws the selected planet, its moons and, around a moon, the parent
   in its own layout. Those bodies are hit exactly where that scene drew them (top-most first) and nowhere else, a swarmed star over the whole of its plates. The host's sun
   is drawn in the sky on the light side, so it is hit there too, and not at the star's own position, which is far off screen. */
export function pickWithClose(
  view: PickView,
  camera: Camera,
  sx: number,
  sy: number,
  systemTime: number,
  worldSeed: number,
  touch: boolean,
  close: CloseHitScene | null,
  comets: ImpactDrawSet | null = null,
): PickHit | null {
  if (close === null) {
    return pickTarget(view, camera, sx, sy, systemTime, worldSeed, touch, comets)
  }
  let starIndex = -1
  for (let i = 0; i < view.count; i++) {
    if (view.id[i] === close.starId) {
      starIndex = i
      break
    }
  }
  let top: CloseHitActor | null = null
  for (const a of close.actors) {
    if (a.alpha !== 0 && Math.hypot(a.sx - sx, a.sy - sy) <= planetHitReachPx(a.r, touch) && (top === null || a.layer >= top.layer)) {
      top = a
    }
  }
  const overSelf = close.self !== undefined && starIndex >= 0 && Math.hypot(close.self.cx - sx, close.self.cy - sy) <= planetHitReachPx(Math.max(close.self.r, close.self.plates ?? 0), touch)
  if (overSelf && (top === null || top.layer !== LAYER_NEIGHBOUR)) {
    return { kind: 'body', index: starIndex }
  }
  if (top === null && starIndex >= 0 && close.suns !== undefined) {
    for (const sun of close.suns) {
      const { x, y, r } = sun.plates !== undefined && sun.alpha !== 0 ? sun.plates : { x: sun.x, y: sun.y, r: sun.radius }
      if (sun.id === close.starId && Math.hypot(x - sx, y - sy) <= planetHitReachPx(r, touch)) {
        return { kind: 'body', index: starIndex }
      }
    }
  }
  if (top !== null && starIndex >= 0) {
    return top.moonIndex === null
      ? { kind: 'planet', starIndex, starId: close.starId, planetIndex: top.planetIndex }
      : { kind: 'moon', starIndex, starId: close.starId, planetIndex: top.planetIndex, moonIndex: top.moonIndex }
  }
  const hit = pickTarget(view, camera, sx, sy, systemTime, worldSeed, touch, comets)
  if (hit !== null && hit.kind !== 'body' && hit.kind !== 'comet' && hit.starId === close.starId && hit.planetIndex === close.planetIndex) {
    return null
  }
  return hit
}

export function pickTarget(
  view: PickView,
  camera: Camera,
  sx: number,
  sy: number,
  systemTime: number,
  worldSeed: number,
  touch = false,
  comets: ImpactDrawSet | null = null,
): PickHit | null {
  const alpha = systemViewAlpha(camera.zoom * ART_SCALE)
  const found = alpha >= SYSTEM_PICK_MIN_ALPHA ? pickPlanet(view, camera, sx, sy, systemTime, worldSeed, touch) : null
  /* A planet under the pointer wins over a comet head: the head ends on its planet, and the planet is the steadier target, so the comet is picked only where no world is. */
  const planet = found !== null || comets === null || alpha < SYSTEM_PICK_MIN_ALPHA ? found : pickComet(view, camera, sx, sy, touch, comets)
  const index = pickBody(view, camera, sx, sy, worldSeed)
  if (index < 0) {
    return planet === null ? pickPlates(view, camera, sx, sy) : planet.hit
  }
  if (planet !== null && planet.ratio <= bodyRatio(view, camera, index, sx, sy, worldSeed)) {
    return planet.hit
  }
  return { kind: 'body', index }
}

/* Where no body or world is: the swarmed star whose plates are under the pointer. */
function pickPlates(view: PickView, camera: Camera, sx: number, sy: number): PickHit | null {
  if (view.plates === undefined || view.plates.size === 0) {
    return null
  }
  for (let i = 0; i < view.count; i++) {
    const px = view.plates.get(view.id[i])?.px
    if (px !== undefined && Math.hypot(camera.worldToScreenX(view.x[i]) - sx, camera.worldToScreenY(view.y[i]) - sy) <= px) {
      return { kind: 'body', index: i }
    }
  }
  return null
}

function bodyRatio(view: PickView, camera: Camera, index: number, sx: number, sy: number, worldSeed: number): number {
  const distance = Math.hypot(camera.worldToScreenX(view.x[index]) - sx, camera.worldToScreenY(view.y[index]) - sy)
  return distance / bodyReachPx(view, index, camera.zoom, worldSeed)
}

function pickPlanet(
  view: PickView,
  camera: Camera,
  sx: number,
  sy: number,
  systemTime: number,
  worldSeed: number,
  touch: boolean,
): { hit: PickHit; ratio: number } | null {
  const collect = systemCollectRadiusPx(camera.zoom)
  const anchor: Point = { x: 0, y: 0 }
  const moonAnchor: Point = { x: 0, y: 0 }
  let best: { hit: PickHit; ratio: number } | null = null
  let bestRatio = Number.POSITIVE_INFINITY
  for (let i = 0; i < view.count; i++) {
    if (!hostsSystem(view.kind[i], view.sysId ? view.sysId[i] : -1)) {
      continue
    }
    const starX = camera.worldToScreenX(view.x[i])
    const starY = camera.worldToScreenY(view.y[i])
    if (Math.hypot(starX - sx, starY - sy) > collect) {
      continue
    }
    const sysId = view.sysId !== undefined && view.sysId[i] >= 0 ? view.sysId[i] : view.id[i]
    const mask = view.sysMask ? view.sysMask[i] : 0
    const cut = view.sysCut ? view.sysCut[i] : 0
    const forming = view.sysForming ? view.sysForming[i] : 0
    const spec = systemOfStar(worldSeed, sysId)
    for (let k = 0; k < spec.planets.length; k++) {
      const p = spec.planets[k]
      if (slotStatus(p, mask, cut, forming) !== null) {
        continue
      }
      planetAnchorInto(anchor, starX, starY, camera.zoom, p, systemTime)
      const planetPx = drawnPlanetPx(spec, p, camera.zoom)
      const distance = Math.hypot(anchor.x - sx, anchor.y - sy)
      const reach = planetHitReachPx(planetPx, touch)
      const ratio = distance / reach
      if (distance <= reach && ratio < bestRatio) {
        bestRatio = ratio
        best = { hit: { kind: 'planet', starIndex: i, starId: view.id[i], planetIndex: k }, ratio }
      }
      const orbits = moonPathsPx(spec, p, camera.zoom, moonOrbitScratch)
      for (let m = 0; m < p.moons.length; m++) {
        const moon = p.moons[m]
        const orbit = orbits[m]
        if (!moonVisible(orbit, planetPx)) {
          continue
        }
        moonAnchorInto(moonAnchor, anchor.x, anchor.y, orbit, moon, systemTime)
        const moonDistance = Math.hypot(moonAnchor.x - sx, moonAnchor.y - sy)
        const moonReach = planetHitReachPx(Math.max(MOON_DOT_PX, moonDrawPx(planetRadiusPx(p.radiusEarth), moon, p.radiusEarth, camera.zoom)), touch)
        const moonRatio = moonDistance / moonReach
        const onParent = distance <= reach && moonDistance > moonReach * MOON_CORE_SHARE
        if (moonDistance <= moonReach && moonRatio < bestRatio && !onParent) {
          bestRatio = moonRatio
          best = {
            hit: { kind: 'moon', starIndex: i, starId: view.id[i], planetIndex: k, moonIndex: m },
            ratio: moonRatio,
          }
        }
      }
    }
  }
  return best
}

/* The impactor head under the pointer, nearest first by its own reach; only the watched host's, only those still falling and only those drawn inside the system's reach. */
function pickComet(view: PickView, camera: Camera, sx: number, sy: number, touch: boolean, comets: ImpactDrawSet): { hit: PickHit; ratio: number } | null {
  if (comets.hostId < 0 || comets.items.length === 0) {
    return null
  }
  let best: { hit: PickHit; ratio: number } | null = null
  const reach = planetHitReachPx(COMET_HEAD_PX, touch)
  for (let i = 0; i < view.count; i++) {
    if (view.id[i] !== comets.hostId) {
      continue
    }
    const starX = camera.worldToScreenX(view.x[i])
    const starY = camera.worldToScreenY(view.y[i])
    for (const item of comets.items) {
      if (item.landed || item.shown < COMET_PICK_SHOWN) {
        continue
      }
      const ratio = Math.hypot(starX + item.dx * camera.zoom - sx, starY + item.dy * camera.zoom - sy) / reach
      if (ratio <= 1 && (best === null || ratio < best.ratio)) {
        best = { hit: { kind: 'comet', starIndex: i, starId: view.id[i], planetIndex: item.slot, key: item.key }, ratio }
      }
    }
  }
  return best
}
