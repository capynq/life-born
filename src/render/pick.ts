import { Flag, Kind } from '../sim/bodies'
import { systemViewAlpha, type Camera } from './camera'
import { ART_SCALE } from '../config'
import { moonPathsPx } from './moonLayout'
import { MOON_DOT_PX, moonAnchorInto, moonDrawPx, moonShown, planetAnchorInto, planetRadiusPx, type Point } from './planets'
import { ballShare, shownPlanetPx } from './worldWear/wornSize'
import { LAYER_NEIGHBOUR } from './lod'
import { systemCollectRadiusPx } from './sceneMath'
import { bodyDiscPx, starReachPx } from './starDisc'
import { lodGrow } from './closeup'
import { hostsSystem, slotStatus, systemOfStar } from '../systems'
import { cappedSpec } from '../systems/ceiling'
import type { WorldWear } from '../systems/rareWorlds'
import type { ImpactDrawSet } from './impactTypes'
import type { PairsNow } from './pairNow'
import { drawnSunInto, sunsParted } from './pairPlace'
import type { PairPoints } from './pairs'
import type { SunIndex } from '../systems/pairStars'
import { bodyPlaceInto } from './strays'
import { onPlace } from './birthDisc/discHit'
import { discPlaceOf, type DiscPlace } from './birthDisc/discPlace'
import { onLoneDisc } from './birthDisc/loneDraw'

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
  sysCeiling?: ArrayLike<number>
  selectGas?: boolean
  rogueIdx?: ArrayLike<number>
  /* The pairs of the drawn frame: either star is hit where it is seen. */
  pairs?: PairsNow | undefined
  /* The bodies the last frame left to a galaxy's paint: what is not seen is not picked. */
  hidden?: ReadonlySet<number>
  /* The plates drawn round the swarmed stars, by body id: `px` is their radius on screen. */
  plates?: ReadonlyMap<number, { px?: number }>
}

export type PickHit =
  /* `sun`: one star of a pair, else the pair as a whole. `disc`: only the disc it was born in is under the pointer. */
  | { kind: 'body'; index: number; sun?: SunIndex; disc?: true }
  | { kind: 'planet'; starIndex: number; starId: number; planetIndex: number; disc?: true }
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

interface Reached {
  distance: number
  /* In the reach of what is hit: 1 and less is a hit. */
  ratio: number
  /* The star of a pair, where its two are drawn apart. */
  sun?: SunIndex
}

const sunAt: Point = { x: 0, y: 0 }
const discAt: Point = { x: 0, y: 0 }

/* The nearer star of a pair whose two are drawn apart, by its own reach. */
function nearerSun(view: PickView, i: number, camera: Camera, sx: number, sy: number): Reached | null {
  const now = view.kind[i] === Kind.Star && (view.pairStage?.[i] ?? 0) > 0 ? view.pairs?.of(view.id[i]) : undefined
  if (!sunsParted(now, view, i, camera.zoom)) {
    return null
  }
  let best: Reached | null = null
  for (const sun of [0, 1] as const) {
    const { x, y } = drawnSunInto(sunAt, now, view, i, camera.zoom, sun)
    const distance = Math.hypot(camera.worldToScreenX(x) - sx, camera.worldToScreenY(y) - sy)
    const ratio = distance / Math.max(MIN_BODY_PICK_PX, (sun === 0 ? now.reach.a : now.reach.b) + STAR_PICK_PAD_PX)
    if (best === null || ratio < best.ratio) {
      best = { distance, ratio, sun }
    }
  }
  return best
}

/* How far the pointer is from a body, or from the nearer star of a pair: between the two of a close pair it is on the pair. */
function hitAt(view: PickView, i: number, camera: Camera, sx: number, sy: number, worldSeed: number): Reached {
  const star = nearerSun(view, i, camera, sx, sy)
  if (star !== null && star.ratio <= 1) {
    return star
  }
  const { x, y } = bodyPlaceInto(sunAt, view, i)
  const distance = Math.hypot(camera.worldToScreenX(x) - sx, camera.worldToScreenY(y) - sy)
  const near = view.kind[i] !== Kind.Star || distance <= STAR_PICK_BOUND_PX * lodGrow(camera.zoom) + (view.pairSep?.[i] ?? 0) * camera.zoom
  return { distance, ratio: near ? distance / bodyReachPx(view, i, camera.zoom, worldSeed) : Infinity }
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
    const { distance, ratio } = hitAt(view, i, camera, sx, sy, worldSeed)
    if (ratio > 1) {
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
  disc?: DiscPlace | null
  wear?: Readonly<WorldWear> | null
}

export interface CloseHitScene {
  starId: number
  planetIndex: number | null
  actors: readonly CloseHitActor[]
  self?: { cx: number; cy: number; r: number; plates?: number; heart?: Point; suns?: { facts: { sun: SunIndex }; at: PairPoints; r: readonly [number, number] } }
}

/* The body a close-up is of, or either star of its pair where the close-up has it; the plates round them count as the star they stand round. */
function hitSelf({ cx, cy, r, plates, heart, suns }: NonNullable<CloseHitScene['self']>, index: number, sx: number, sy: number, touch: boolean): PickHit | null {
  const over = (x: number, y: number, px: number): boolean => Math.hypot(x - sx, y - sy) <= planetHitReachPx(px, touch)
  const plated = plates !== undefined && over(heart?.x ?? cx, heart?.y ?? cy, plates)
  if (suns === undefined) {
    return plated || over(cx, cy, r) ? { kind: 'body', index } : null
  }
  const { at, facts } = suns
  if (over(cx, cy, r)) {
    return { kind: 'body', index, sun: facts.sun }
  }
  const [x, y] = facts.sun === 0 ? [at.bx, at.by] : [at.ax, at.ay]
  const other = facts.sun === 0 ? 1 : 0
  if (over(x, y, suns.r[other])) {
    return { kind: 'body', index, sun: other }
  }
  return plated ? { kind: 'body', index, sun: Math.hypot(at.ax - sx, at.ay - sy) <= Math.hypot(at.bx - sx, at.by - sy) ? 0 : 1 } : null
}

/* At the family and close stops the close-up scene draws the selected planet, its moons and, around a moon, the parent
   in its own layout. Those bodies are hit exactly where that scene drew them (top-most first) and nowhere else. The star is drawn once, where it is, under them, so it is hit as on the map wherever none of them is. */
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
  const ghost = (hit: PickHit | null): boolean => hit !== null && hit.kind !== 'body' && hit.kind !== 'comet' && hit.starId === close.starId && hit.planetIndex === close.planetIndex
  let starIndex = -1
  for (let i = 0; i < view.count; i++) {
    if (view.id[i] === close.starId) {
      starIndex = i
      break
    }
  }
  let top: CloseHitActor | null = null
  for (const a of close.actors) {
    if (a.alpha !== 0 && Math.hypot(a.sx - sx, a.sy - sy) <= planetHitReachPx(a.r * ballShare(a.wear), touch) && (top === null || a.layer >= top.layer)) {
      top = a
    }
  }
  const own = close.self === undefined || starIndex < 0 ? null : hitSelf(close.self, starIndex, sx, sy, touch)
  if (own !== null && (top === null || top.layer !== LAYER_NEIGHBOUR)) {
    return own
  }
  if (top !== null && starIndex >= 0) {
    return top.moonIndex === null
      ? { kind: 'planet', starIndex, starId: close.starId, planetIndex: top.planetIndex }
      : { kind: 'moon', starIndex, starId: close.starId, planetIndex: top.planetIndex, moonIndex: top.moonIndex }
  }
  const solid = pickSolid(view, camera, sx, sy, systemTime, worldSeed, touch, comets)
  if (solid !== null && !ghost(solid)) {
    return solid
  }
  const dusty = starIndex < 0 ? undefined : close.actors.find((a) => a.alpha !== 0 && a.moonIndex === null && onPlace(a.disc, sx - a.sx, sy - a.sy))
  if (dusty !== undefined) {
    return { kind: 'planet', starIndex, starId: close.starId, planetIndex: dusty.planetIndex, disc: true }
  }
  if (solid !== null) {
    return null
  }
  const { self } = close
  if (self !== undefined && starIndex >= 0 && onLoneDisc(close.starId, self.r, camera.zoom, sx - self.cx, sy - self.cy)) {
    return { kind: 'body', index: starIndex, disc: true }
  }
  const hit = pickDisc(view, camera, sx, sy, systemTime, worldSeed) ?? pickPlates(view, camera, sx, sy)
  return ghost(hit) ? null : hit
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
  return pickSolid(view, camera, sx, sy, systemTime, worldSeed, touch, comets) ?? pickDisc(view, camera, sx, sy, systemTime, worldSeed) ?? pickPlates(view, camera, sx, sy)
}

/* The world, comet or body under the pointer. */
function pickSolid(view: PickView, camera: Camera, sx: number, sy: number, systemTime: number, worldSeed: number, touch: boolean, comets: ImpactDrawSet | null): PickHit | null {
  const alpha = systemViewAlpha(camera.zoom * ART_SCALE)
  const found = alpha >= SYSTEM_PICK_MIN_ALPHA ? pickPlanet(view, camera, sx, sy, systemTime, worldSeed, touch) : null
  /* A planet under the pointer wins over a comet head: the head ends on its planet, and the planet is the steadier target, so the comet is picked only where no world is. */
  const planet = found !== null || comets === null || alpha < SYSTEM_PICK_MIN_ALPHA ? found : pickComet(view, camera, sx, sy, touch, comets)
  const index = pickBody(view, camera, sx, sy, worldSeed)
  if (index < 0) {
    return planet?.hit ?? null
  }
  const { ratio, sun } = hitAt(view, index, camera, sx, sy, worldSeed)
  if (planet !== null && planet.ratio <= ratio) {
    return planet.hit
  }
  return { kind: 'body', index, ...(sun === undefined ? {} : { sun }) }
}

/* Where no body or world is: the one whose birth disc is under the pointer. */
function pickDisc(view: PickView, camera: Camera, sx: number, sy: number, systemTime: number, worldSeed: number): PickHit | null {
  const shown = systemViewAlpha(camera.zoom * ART_SCALE) >= SYSTEM_PICK_MIN_ALPHA
  const collect = systemCollectRadiusPx(camera.zoom)
  for (let i = 0; i < view.count; i++) {
    if (view.hidden?.has(view.id[i]) === true) {
      continue
    }
    const { x, y } = bodyPlaceInto(sunAt, view, i)
    if (onLoneDisc(view.id[i], bodyDiscPx(view, i, camera.zoom, worldSeed), camera.zoom, sx - camera.worldToScreenX(x), sy - camera.worldToScreenY(y))) {
      return { kind: 'body', index: i, disc: true }
    }
    const starX = camera.worldToScreenX(view.x[i])
    const starY = camera.worldToScreenY(view.y[i])
    if (!shown || !hostsSystem(view.kind[i], view.sysId?.[i] ?? -1) || Math.hypot(starX - sx, starY - sy) > collect) {
      continue
    }
    const spec = cappedSpec(systemOfStar(worldSeed, view.sysId !== undefined && view.sysId[i] >= 0 ? view.sysId[i] : view.id[i]), view.sysCeiling?.[i] ?? 0)
    for (const [k, p] of spec.planets.entries()) {
      const place = discPlaceOf(spec, p, camera.zoom)
      if (place === null || slotStatus(p, view.sysMask?.[i] ?? 0, view.sysCut?.[i] ?? 0, view.sysForming?.[i] ?? 0) !== null) {
        continue
      }
      const at = planetAnchorInto(discAt, starX, starY, camera.zoom, p, systemTime)
      if (onPlace(place, sx - at.x, sy - at.y)) {
        return { kind: 'planet', starIndex: i, starId: view.id[i], planetIndex: k, disc: true }
      }
    }
  }
  return null
}

/* Where nothing else is: the swarmed star whose plates are under the pointer. */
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
    const spec = cappedSpec(systemOfStar(worldSeed, sysId), view.sysCeiling?.[i] ?? 0)
    for (let k = 0; k < spec.planets.length; k++) {
      const p = spec.planets[k]
      if (slotStatus(p, mask, cut, forming) !== null) {
        continue
      }
      planetAnchorInto(anchor, starX, starY, camera.zoom, p, systemTime)
      const planetPx = shownPlanetPx(spec, p, camera.zoom)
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
        if (!moonShown(moon, orbit, planetPx)) {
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
