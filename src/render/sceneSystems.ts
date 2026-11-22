import { namedVisible } from '../names/namedSystem'
import { ACCRETION } from '../config'
import { hostsSystem, systemReachWorld, visibleSpec, type SystemSpec } from '../systems'
import { companionRadius, pairAt, type PairDisplay } from '../systems/pairDisplay'
import { GAME_MASS_PER_SUN } from '../systems/star'
import { ageHost, habitabilityLight, hostTimeOf } from '../systems/habitability'
import { drawSystemFront, placeLabels, type SystemAnchor, type SystemLabel, type SystemVisibility } from './planets'
import { edgeCrossing, EDGE_INSET_PX, pairPoints, type PairEdgeMark } from './pairs'
import { clampToFree, type BoxRect } from './edgeClamp'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { focusDimFor, SYSTEM_PAIR_MIN_ALPHA, SYSTEM_SCREEN_MARGIN_PX, systemCollectRadiusPx } from './sceneMath'
import type { ActiveSystem, SceneState, SystemRoster } from './sceneState'
import type { BodyView } from './view'

export const SYSTEM_DRAW_CAP = 24
const LABEL_MIN_CLOSE_ALPHA = 0.5
const SYSTEM_LABEL_MIN_ALPHA = 1
const PAIR_CLEAR_PAD_PX = 5

export function collectSystems(
  roster: SystemRoster,
  view: BodyView,
  camera: Camera,
  alpha: number,
  resolveSystem: (sysId: number) => SystemSpec,
  worldSeed: number,
  visibility: SystemVisibility,
): void {
  roster.count = 0
  visibility.systemVisible = false
  visibility.habitableVisible = false
  visibility.lavaVisible = false
  visibility.systemAt = undefined
  visibility.habitableAt = undefined
  visibility.lavaAt = undefined
  if (alpha <= 0) {
    return
  }
  const vw = camera.viewW
  const vh = camera.viewH
  const collect = systemCollectRadiusPx(camera.zoom)
  for (let i = 0; i < view.count; i++) {
    if (!hostsSystem(view.kind[i], view.sysId ? view.sysId[i] : -1)) {
      continue
    }
    const sx = camera.worldToScreenX(view.x[i])
    const sy = camera.worldToScreenY(view.y[i])
    if (sx < -collect || sx > vw + collect || sy < -collect || sy > vh + collect) {
      continue
    }
    const id = view.id ? view.id[i] : i
    const sysId = view.sysId !== undefined && view.sysId[i] >= 0 ? view.sysId[i] : id
    const full = resolveSystem(sysId)
    const forming = view.sysForming ? view.sysForming[i] : 0
    const spec = visibleSpec(full, view.sysMask ? view.sysMask[i] : 0, view.sysCut ? view.sysCut[i] : 0, undefined, forming)
    const starId = view.id ? view.id[i] : i
    const pair = pairAt(worldSeed, view, i, starId)
    const reachWorld = pair !== null && pair.regime !== 'close' ? Math.max(systemReachWorld(full), companionRadius(pair)) : systemReachWorld(full)
    const reach = reachWorld * camera.zoom + SYSTEM_SCREEN_MARGIN_PX
    if (sx + reach < 0 || sx - reach > vw || sy + reach < 0 || sy - reach > vh) {
      continue
    }
    const bodyMass = view.mass ? view.mass[i] : ACCRETION.starMass
    const host = ageHost(bodyMass, pair, hostTimeOf(view, i))
    const dist = Math.hypot(sx - vw / 2, sy - vh / 2)
    offerSystem(roster, i, id, sysId, sx, sy, dist, spec, full, host.mass, host.pair, view.x[i], view.y[i], forming)
  }
  let withPlanets = false
  for (let k = 0; k < roster.count; k++) {
    withPlanets = withPlanets || roster.slots[k].spec.planets.length > 0
  }
  visibility.systemVisible = withPlanets && alpha >= 0.5
  visibility.systemAt = firstWithPlanets(roster)
}

function anchorOf(slot: ActiveSystem): SystemAnchor {
  return { starId: slot.id, x: slot.wx, y: slot.wy }
}

function firstWithPlanets(roster: SystemRoster): SystemAnchor | undefined {
  for (let k = 0; k < roster.count; k++) {
    if (roster.slots[k].spec.planets.length > 0) {
      return anchorOf(roster.slots[k])
    }
  }
  return undefined
}

function offerSystem(
  roster: SystemRoster,
  index: number,
  id: number,
  sysId: number,
  sx: number,
  sy: number,
  dist: number,
  spec: SystemSpec,
  full: SystemSpec,
  mass: number,
  pair: PairDisplay | null,
  wx: number,
  wy: number,
  forming: number,
): void {
  const slots = roster.slots
  if (roster.count === SYSTEM_DRAW_CAP && dist >= slots[SYSTEM_DRAW_CAP - 1].dist) {
    return
  }
  let k = roster.count < SYSTEM_DRAW_CAP ? roster.count : SYSTEM_DRAW_CAP - 1
  if (roster.count < SYSTEM_DRAW_CAP) {
    roster.count++
  }
  const slot = slots[k]
  while (k > 0 && slots[k - 1].dist > dist) {
    slots[k] = slots[k - 1]
    k--
  }
  slots[k] = slot
  slot.index = index
  slot.id = id
  slot.wx = wx
  slot.wy = wy
  slot.sysId = sysId
  slot.sx = sx
  slot.sy = sy
  slot.dist = dist
  slot.spec = spec
  slot.full = full
  slot.mass = mass
  slot.pair = pair
  slot.forming = forming === 0 ? null : { planets: full.planets, bits: forming }
  slot.light = habitabilityLight(mass, pair)
}

export function drawSystemFronts(
  fb: Framebuffer,
  roster: SystemRoster,
  camera: Camera,
  state: SceneState,
  alpha: number,
  close: number,
  nameSystem: ((sysId: number, starId: number) => SystemSpec) | null,
  visibility: SystemVisibility,
): SystemLabel[] {
  const labelled = alpha >= SYSTEM_LABEL_MIN_ALPHA && close >= LABEL_MIN_CLOSE_ALPHA && state.labelStarId !== undefined
  roster.labels.length = 0
  for (let k = 0; k < roster.count; k++) {
    const sys: ActiveSystem = roster.slots[k]
    const isLabelled = labelled && sys.id === state.labelStarId
    if (isLabelled) {
      roster.labels.length = 0
    }
    const named = isLabelled && nameSystem !== null ? nameSystem(sys.sysId, sys.id) : null
    const spec = named === null ? sys.spec : namedVisible(sys.spec, sys.full, named)
    const lavaBefore = visibility.lavaVisible
    const habitableBefore = visibility.habitableVisible
    drawSystemFront(fb, sys.sx, sys.sy, camera.zoom, spec, sys.light, state.systemTime ?? 0, alpha * focusDimFor(sys.id, state.focusStarId), {
      emissive: true,
      labels: isLabelled ? roster.labels : null,
      visibility,
      gapSpec: named === null ? sys.full : named,
      pair: sys.pair,
      skipPlanet: state.close !== undefined && sys.id === state.close.starId ? state.close.planetIndex ?? undefined : undefined,
    })
    if (!lavaBefore && visibility.lavaVisible) {
      visibility.lavaAt = anchorOf(sys)
    }
    if (!habitableBefore && visibility.habitableVisible) {
      visibility.habitableAt = anchorOf(sys)
    }
  }
  return labelled && roster.labels.length > 0 ? placeLabels(roster.labels) : []
}

export function pairEdgeFor(roster: SystemRoster, camera: Camera, state: SceneState, alpha: number, freeBoxes: readonly BoxRect[]): PairEdgeMark | null {
  if (state.focusStarId === undefined || alpha < SYSTEM_PAIR_MIN_ALPHA) {
    return null
  }
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    if (sys.id !== state.focusStarId) {
      continue
    }
    if (sys.pair === null || sys.pair.regime === 'close') {
      return null
    }
    const p = pairPoints(sys.pair, sys.sx, sys.sy, camera.zoom, state.systemTime ?? 0)
    const hit = edgeCrossing(sys.sx, sys.sy, p.bx, p.by, EDGE_INSET_PX, EDGE_INSET_PX, camera.viewW - EDGE_INSET_PX, camera.viewH - EDGE_INSET_PX)
    if (hit === null) {
      return null
    }
    const free = clampToFree(hit.x, hit.y, { left: EDGE_INSET_PX, top: EDGE_INSET_PX, right: camera.viewW - EDGE_INSET_PX, bottom: camera.viewH - EDGE_INSET_PX }, freeBoxes, PAIR_CLEAR_PAD_PX)
    return free === null ? null : { ...hit, x: free.x, y: free.y, massSuns: sys.pair.mB / GAME_MASS_PER_SUN }
  }
  return null
}
