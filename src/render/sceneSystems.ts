import { namedVisible } from '../names/namedSystem'
import { ACCRETION } from '../config'
import { effectiveSpec, hostsSystem, systemReachWorld, visibleSpec, type SystemSpec } from '../systems'
import { pairAt, type PairDisplay } from '../systems/pairDisplay'
import { drawnShapeOf, farthestOf } from '../systems/pairOrbit'
import { hostClimate } from '../systems/handRows'
import { hostCeiling } from '../systems/lost'
import { ageHost, habitabilityLight, hostTimeOf } from '../systems/habitability'
import { drawComets } from './cometDraw'
import { drawSystemBack, drawSystemFront, type SystemAnchor, type SystemVisibility } from './planets'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { askWorldsOver } from './frontWorlds'
import { drawPairGround } from './pairDraw'
import { pairNowOf, placePair } from './pairNow'
import { focusDimFor, SYSTEM_SCREEN_MARGIN_PX, systemCollectRadiusPx } from './sceneMath'
import type { ActiveSystem, SceneState, SystemRoster } from './sceneState'
import { swarmBasePx } from './swarmSize'
import type { SceneTags } from './systemTag'
import { drawTrojans } from './trojans/trojanDraw'
import type { BodyView } from './view'

export const SYSTEM_DRAW_CAP = 24
const LABEL_MIN_CLOSE_ALPHA = 0.5
const SYSTEM_LABEL_MIN_ALPHA = 1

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
    const full = effectiveSpec(resolveSystem(sysId), view.sysTraits ? view.sysTraits[i] : 0, hostClimate(view, i), hostCeiling(view, i))
    const forming = view.sysForming ? view.sysForming[i] : 0
    const spec = visibleSpec(full, view.sysMask ? view.sysMask[i] : 0, view.sysCut ? view.sysCut[i] : 0, undefined, forming)
    const starId = view.id ? view.id[i] : i
    const now = view.pairs?.of(starId)
    const pair = now?.pair ?? pairAt(worldSeed, view, i, starId)
    const reachWorld = pair !== null && pair.regime !== 'close' ? Math.max(systemReachWorld(full), farthestOf(now?.motion.shape ?? drawnShapeOf(pair))) : systemReachWorld(full)
    const reach = reachWorld * camera.zoom + SYSTEM_SCREEN_MARGIN_PX
    if (sx + reach < 0 || sx - reach > vw || sy + reach < 0 || sy - reach > vh) {
      continue
    }
    const bodyMass = view.mass ? view.mass[i] : ACCRETION.starMass
    const host = ageHost(bodyMass, pair, hostTimeOf(view, i))
    const dist = Math.hypot(sx - vw / 2, sy - camera.centreY)
    offerSystem(roster, i, id, sysId, sx, sy, dist, spec, full, host.mass, host.pair, view.x[i], view.y[i], forming, view.radius[i], swarmBasePx(view.kind[i], view.flags?.[i] ?? 0, pair, view.life?.[i]))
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
  radius: number,
  base: number,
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
  slot.radius = radius
  slot.base = base
  slot.spec = spec
  slot.full = full
  slot.mass = mass
  slot.pair = pair
  slot.forming = forming === 0 ? null : { planets: full.planets, bits: forming }
  slot.light = habitabilityLight(mass, pair)
}

/* The dim ground of every drawn system, a pair's paths among it, under all stars and worlds. */
export function drawSystemBacks(fb: Framebuffer, roster: SystemRoster, view: BodyView, camera: Camera, state: SceneState, alpha: number, worldSeed: number): void {
  const { zoom } = camera
  const t = state.systemTime ?? 0
  for (let k = 0; k < roster.count; k++) {
    const sys = roster.slots[k]
    const shown = alpha * focusDimFor(sys.id, state.focusStarId)
    drawSystemBack(fb, sys.sx, sys.sy, zoom, sys.spec, sys.light, t, sys.sysId, shown, sys.pair, sys.forming ?? null, sys.full)
    drawTrojans(fb, sys.sx, sys.sy, zoom, sys.spec, sys.full, view.mass?.[sys.index] ?? sys.mass, t, shown, sys.pair)
    const now = sys.pair === null ? null : pairNowOf(view, sys.index, sys.id, zoom, worldSeed, t)
    if (now !== null && placePair(now, view, sys.index, zoom, worldSeed)) {
      drawPairGround(fb, { pair: now.pair, motion: now.motion, discs: now.discs, ppw: zoom, cx: sys.sx - now.places.cx * zoom, cy: sys.sy - now.places.cy * zoom }, shown)
    }
  }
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
  tags: SceneTags,
): void {
  const labelled = alpha >= SYSTEM_LABEL_MIN_ALPHA && close >= LABEL_MIN_CLOSE_ALPHA && state.labelStarId !== undefined
  const { worldRig } = state
  for (let k = 0; k < roster.count; k++) {
    const sys: ActiveSystem = roster.slots[k]
    const isLabelled = labelled && sys.id === state.labelStarId
    const named = isLabelled && nameSystem !== null ? nameSystem(sys.sysId, sys.id) : null
    const spec = named === null ? sys.spec : namedVisible(sys.spec, sys.full, named)
    askWorldsOver(sys, camera.zoom, alpha * focusDimFor(sys.id, state.focusStarId), state)
    const lavaBefore = visibility.lavaVisible
    const habitableBefore = visibility.habitableVisible
    drawSystemFront(fb, sys.sx, sys.sy, camera.zoom, spec, sys.light, state.systemTime ?? 0, alpha * focusDimFor(sys.id, state.focusStarId), {
      emissive: true,
      names: isLabelled ? tags.names : null,
      discs: alpha >= SYSTEM_LABEL_MIN_ALPHA ? tags.discs : null,
      rigOf: worldRig === undefined ? null : (planetIndex, light, time) => worldRig(sys.id, planetIndex, light, time),
      visibility,
      gapSpec: named === null ? sys.full : named,
      pair: sys.pair,
      skipMask: (sys.over ?? 0) | (state.close !== undefined && sys.id === state.close.starId ? (state.close.drawnPlanets ?? (state.close.planetIndex === null ? 0 : 1 << state.close.planetIndex)) : 0),
    })
    if (state.impacts !== undefined && state.impacts.hostId === sys.id && state.impacts.items.length > 0) {
      drawComets(fb, sys.sx, sys.sy, camera.zoom, state.impacts.items, alpha * focusDimFor(sys.id, state.focusStarId), state.close?.comet?.key ?? -1, sys.full, ~(sys.over ?? 0))
    }
    if (!lavaBefore && visibility.lavaVisible) {
      visibility.lavaAt = anchorOf(sys)
    }
    if (!habitableBefore && visibility.habitableVisible) {
      visibility.habitableAt = anchorOf(sys)
    }
  }
}
