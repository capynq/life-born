import { Flag, Kind } from '../sim/bodies'
import { namedVisible } from '../names/namedSystem'
import { Starfield } from './background'
import { Bloom } from './bloom'
import { CLOUD_FACTOR, CloudLayer, type NebulaeLevel } from './cloudLayer'
import { BANG_FLASH_PEAK, FIRST_LIGHT_RADIUS_PX, FIRST_LIGHT_RGB, firstLightAlpha, shiftedTint, type FirstLightPose, type OpeningLook } from './opening'
import { NEAR_FLOOR_ZOOM, systemViewAlpha, type Camera } from './camera'
import { MIN_MEMBERS } from '../galaxies/cluster'
import type { Galaxy } from '../galaxies/tracker'
import { closeAlpha } from './closeup'
import { drawCloseScene, type CloseScene } from './closeScene'
import { DarkMatterLayer, DustLayer } from './dust'
import { Effects } from './effects'
import { IDLE_RING_PERIOD, SINGULARITY_HOVER_GLOW, singularityRings, type BangLook, type SingularityLook } from './bangFx'
import { GalaxyBorders } from './galaxyBorders'
import { Framebuffer } from './framebuffer'
import { ACCRETION, ART_SCALE } from '../config'
import { bayer } from './dither'
import { C } from './palette'
import { drawPlanetMarks } from './planetMarks'
import { habitabilityLight, type HabitabilityCache } from './planetOverlay'
import { circle, ditherCircle, emitDisc, fillCircle, fillRect, ring } from './raster'
import { drawGiant, drawPulsar, drawStar, drawWhiteDwarf, giantCorePx, giantPulse, starCorePx } from './stars'
import {
  drawSystemBack,
  drawSystemFront,
  placeLabels,
  type LabelCandidate,
  type SystemLabel,
  type SystemVisibility,
} from './planets'
import { hostsSystem, starLight, systemOfStar, systemReachWorld, SYSTEM_REACH_BOUND_WORLD, visibleSpec, type StarLight, type SystemSpec } from '../systems'
import { companionRadius, pairAt, type PairDisplay } from '../systems/pairDisplay'
import { GAME_MASS_PER_SUN } from '../systems/star'
import { drawEdgeChevron, drawPairDot, drawPairSuns, edgeCrossing, EDGE_INSET_PX, pairPoints, type EdgeCrossing, type PairEdgeMark } from './pairs'
import { clampToFree, type BoxRect } from './edgeClamp'
import type { BodyView } from './view'

export interface BodyMarker {
  x: number
  y: number
  r: number
  px?: number
}

export interface SceneState {
  epoch: 'singularity' | 'inflation' | 'cosmos'
  time: number
  realTime: number
  showDarkMatter: boolean
  simTime?: number
  halos?: ArrayLike<number>
  systemTime?: number
  labelStarId?: number
  focusStarId?: number
  selected?: BodyMarker
  hover?: BodyMarker
  planetMarks?: HabitabilityCache
  planetHighlight?: boolean
  singularity?: SingularityLook
  bang?: BangLook
  close?: CloseScene
  galaxies?: readonly Galaxy[]
  opening?: OpeningLook
  firstLight?: FirstLightPose
  redshift?: number
  borderFade?: number
  tint?: ReadonlySet<number>
}

const FIRST_LIGHT_STAR_EMIT = 2
const HOT_RAMP: readonly number[] = [C.starYellow, C.starOrange, C.starRed, C.starDeepRed, C.maroon, C.void]
const BANG_FLASH_RAMP: readonly number[] = [C.starPale, C.starYellow, C.starOrange]
const GRAIN_RATE = 24
const STEP_EDGE = 0.15
const SOLID_COVER = 0.5
const FLASH_SOLID_MIN = 0.5
const FIRST_LIGHT_CHEVRON_PX = 18
const FIRST_LIGHT_CHEVRON_MIN_ALPHA = 0.3

interface ActiveSystem {
  index: number
  id: number
  sysId: number
  sx: number
  sy: number
  dist: number
  spec: SystemSpec
  full: SystemSpec
  light: StarLight
  mass: number
  pair: PairDisplay | null
}

const BLOOM_FACTOR = 4
const SYSTEM_PAIR_MIN_ALPHA = 0.5
const SINGULARITY_DISC_RADIUS = 18
const SINGULARITY_CORE_RADIUS = 2
const SINGULARITY_DITHER_RADIUS = 4
const SINGULARITY_SPARKLE_BASE = 6
const RING_HALF_THICKNESS = 0.5
const SPARKLE_COUNT = 4
const RING_CORE_PAD_PX = 2
const BRACKET_LENGTH = 3
const BRACKET_MIN_REACH = 4
const BRACKET_PAD = RING_CORE_PAD_PX
const BRACKET_PULSE_RATE = 3
const HOVER_MIN_REACH = 3
const HOVER_PAD = RING_CORE_PAD_PX
const HOVER_DENSITY = 0.5
export const BLACK_HOLE_CAP_PX = 5
const LABEL_MIN_CLOSE_ALPHA = 0.5
export const SYSTEM_DRAW_CAP = 24
const SYSTEM_SCREEN_MARGIN_PX = 4
const SYSTEM_LABEL_MIN_ALPHA = 1
const FOCUS_DIM = 0.35
const PAIR_EDGE_ALPHA = 0.6
const PAIR_CLEAR_PAD_PX = 5
const BORDER_HIDE_SYSTEM_ALPHA = 0.8

export function memberTintOf(galaxies: readonly Galaxy[] | undefined, uid: number | null | undefined): ReadonlySet<number> | undefined {
  if (galaxies === undefined || uid === null || uid === undefined) {
    return undefined
  }
  return galaxies.find((g) => g.uid === uid)?.members
}

export function galaxyBorderFade(systemAlpha: number): number {
  return systemAlpha >= BORDER_HIDE_SYSTEM_ALPHA ? 0 : 1 - systemAlpha
}

export const FAR_SPACING_PX = 2
export const FAR_BAND_RATIO = 0.6
export const FAR_BRIGHT_MASS = 40
export const GLOW_GAIN = 0.8
export const GLOW_MASS_REF = 200
export const GLOW_MIN_SIGMA_PX = 1.5
export const GLOW_RADIUS_SCALE = 0.5
const GLOW_CUTOFF_SIGMA = 2
const GLOW_DOT_MAX_SIGMA = 40
const WARM_WHITE: readonly number[] = [1, 0.92, 0.8]
const BLUER_WHITE: readonly number[] = [0.86, 0.93, 1]

export function farZoomOf(galaxies: readonly Galaxy[] | undefined): number {
  if (galaxies === undefined) {
    return 0
  }
  let densest = Infinity
  for (let k = 0; k < galaxies.length; k++) {
    const g = galaxies[k]
    if (g.count < MIN_MEMBERS || g.established === false || g.radius <= 0) {
      continue
    }
    densest = Math.min(densest, Math.sqrt((Math.PI * g.radius * g.radius) / g.count))
  }
  if (densest === Infinity) {
    return 0
  }
  return Math.min(NEAR_FLOOR_ZOOM, FAR_SPACING_PX / densest)
}

export function starLodAlpha(zoom: number, farZoom: number): number {
  if (farZoom <= 0) {
    return 1
  }
  const lo = farZoom * FAR_BAND_RATIO
  const t = Math.min(1, Math.max(0, (zoom - lo) / (farZoom - lo)))
  return t * t * (3 - 2 * t)
}

export function isBrightStar(view: BodyView, i: number): boolean {
  return (view.flags !== undefined && (view.flags[i] & Flag.Giant) !== 0) || (view.mass !== undefined && view.mass[i] >= FAR_BRIGHT_MASS)
}

export function focusDimFor(id: number, focusId: number | undefined): number {
  return focusId === undefined || id === focusId ? 1 : FOCUS_DIM
}

export function otherStarDim(alpha: number): number {
  return 1 - (1 - FOCUS_DIM) * alpha
}

export function blackHoleRadiusPx(radiusPx: number): number {
  return Math.min(Math.max(1, radiusPx), BLACK_HOLE_CAP_PX)
}

export function clampedRadiusPx(kind: number, flags: number, radiusPx: number, realTime: number): number {
  if (kind === Kind.Star) {
    return flags & Flag.Giant ? giantCorePx(radiusPx, giantPulse(realTime)) : starCorePx(radiusPx)
  }
  if (kind === Kind.BlackHole) {
    return blackHoleRadiusPx(radiusPx)
  }
  return Math.max(1, radiusPx)
}

export function markerPx(marker: BodyMarker, camera: Camera): number {
  return marker.px ?? marker.r * camera.zoom
}

export function markerReachPx(px: number, pad: number, min: number): number {
  return Math.max(min, px + pad)
}

export function systemCollectRadiusPx(zoomPxPerWorld: number): number {
  return SYSTEM_REACH_BOUND_WORLD * zoomPxPerWorld + SYSTEM_SCREEN_MARGIN_PX
}

const EMPTY_SPEC: SystemSpec = { designation: '', planets: [], belts: [] }
const NEBULA_THIN_IN_SYSTEM = 0.8
const ROGUE_CORE_COLOR = C.ice
const ROGUE_RING_COLOR = C.slate
const ROGUE_RING_DENSITY = 0.5
const ROGUE_RING_INNER_PX = 2.5
const ROGUE_RING_OUTER_PX = 3.5

function drawRogue(fb: Framebuffer, sx: number, sy: number): void {
  fillRect(fb, Math.round(sx) - 1, Math.round(sy) - 1, 2, 2, ROGUE_CORE_COLOR)
  ring(fb, sx, sy, ROGUE_RING_INNER_PX, ROGUE_RING_OUTER_PX, ROGUE_RING_COLOR, ROGUE_RING_DENSITY)
}

function frameHash(x: number, y: number, k: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

function stepIndex(ramp: readonly number[], t: number, x: number, y: number, k: number): number {
  const s = Math.min(1, Math.max(0, t)) * (ramp.length - 1)
  const i = Math.min(ramp.length - 2, Math.floor(s))
  const f = s - i
  const edge = f > 1 - STEP_EDGE ? (f - (1 - STEP_EDGE)) / STEP_EDGE : 0
  return edge > frameHash(x, y, k) ? ramp[i + 1] : ramp[i]
}

function fadeSet(fb: Framebuffer, x: number, y: number, index: number, alpha: number): void {
  if (alpha >= 1 || alpha > bayer(Math.floor(x), Math.floor(y))) {
    fb.set(x, y, index)
  }
}

export class SceneRenderer {
  readonly fb: Framebuffer
  readonly bloom: Bloom
  readonly effects: Effects
  readonly clouds = new CloudLayer()
  cloudLevel: NebulaeLevel = 'normal'
  private readonly starfield: Starfield
  private readonly dust: DustLayer
  private readonly rockyDust: DustLayer
  private readonly darkMatter: DarkMatterLayer
  readonly borders = new GalaxyBorders()
  private tint: ReadonlySet<number> | undefined
  private readonly tintMarks: number[] = []
  private readonly worldSeed: number
  resolveSystem: (sysId: number) => SystemSpec = (sysId) => systemOfStar(this.worldSeed, sysId)
  nameSystem: ((sysId: number, starId: number) => SystemSpec) | null = null
  private readonly active: ActiveSystem[] = []
  private activeCount = 0
  private labelCandidates: LabelCandidate[] = []
  readonly systemVisibility: SystemVisibility = { systemVisible: false, habitableVisible: false, lavaVisible: false }
  systemLabels: SystemLabel[] = []
  pairEdge: PairEdgeMark | null = null
  freeBoxes: readonly BoxRect[] = []

  constructor(width: number, height: number, seed: number) {
    this.fb = new Framebuffer(width, height)
    this.bloom = new Bloom(BLOOM_FACTOR)
    this.effects = new Effects()
    this.starfield = new Starfield(seed)
    this.dust = new DustLayer()
    this.rockyDust = new DustLayer(true)
    this.darkMatter = new DarkMatterLayer()
    this.worldSeed = seed
    for (let k = 0; k < SYSTEM_DRAW_CAP; k++) {
      this.active.push({ index: 0, id: 0, sysId: 0, sx: 0, sy: 0, dist: 0, spec: EMPTY_SPEC, full: EMPTY_SPEC, light: starLight(0), mass: 0, pair: null })
    }
  }

  resize(width: number, height: number): void {
    this.fb.resize(width, height)
  }

  activeClouds(): CloudLayer | null {
    return this.cloudLevel === 'off' ? null : this.clouds
  }

  draw(view: BodyView, camera: Camera, state: SceneState): void {
    const { fb } = this
    fb.clear(C.void)
    this.tint = state.tint
    this.tintMarks.length = 0
    const clouds = this.activeClouds()
    if (clouds !== null) {
      clouds.ensure(fb.width, fb.height)
      clouds.clear()
      clouds.setLevel(this.cloudLevel)
      if (state.opening !== undefined) {
        clouds.setBackdrop(state.opening)
      }
    }
    this.starfield.draw(fb, camera, state.realTime)
    if (state.epoch === 'singularity') {
      this.drawSingularity(camera, state.realTime, state.singularity)
    }
    if (state.showDarkMatter) {
      this.darkMatter.draw(fb, view, camera, state.halos)
    }
    const alpha = systemViewAlpha(camera.zoom * ART_SCALE)
    const close = closeAlpha(camera.zoom)
    this.collectSystems(view, camera, alpha)
    for (let k = 0; k < this.activeCount; k++) {
      const sys = this.active[k]
      drawSystemBack(fb, sys.sx, sys.sy, camera.zoom, sys.spec, sys.light, alpha * close * this.systemDim(sys, state), sys.pair)
    }
    this.dust.draw(fb, view, camera, undefined, clouds)
    this.rockyDust.draw(fb, view, camera, undefined, clouds)
    const starAlpha = starLodAlpha(camera.zoom, farZoomOf(state.galaxies))
    if (starAlpha < 1 && state.galaxies !== undefined) {
      this.drawGlows(state.galaxies, camera, 1 - starAlpha, clouds, state.redshift)
    }
    this.borders.draw(fb, camera, galaxyBorderFade(alpha) * (state.borderFade ?? 1), starAlpha)
    this.drawSystemFronts(camera, state, alpha, close)
    if (state.close !== undefined) {
      drawCloseScene(fb, state.close, close)
    }
    this.drawBodies(view, camera, state.realTime, state.focusStarId, otherStarDim(alpha), alpha, state.systemTime ?? 0, starAlpha)
    if (state.planetMarks !== undefined) {
      drawPlanetMarks(fb, view, camera, state.planetMarks, 1 - alpha, { realTime: state.realTime, hiddenId: state.focusStarId, highlight: state.planetHighlight === true })
    }
    const grain = Math.floor(state.realTime * GRAIN_RATE)
    if (state.firstLight !== undefined) {
      this.drawFirstLight(camera, state.firstLight, clouds, grain)
    }
    this.effects.update(state.realTime, state.simTime)
    this.effects.draw(fb, camera, state.realTime, 1 - NEBULA_THIN_IN_SYSTEM * alpha, clouds)
    if (state.bang !== undefined) {
      this.drawBang(camera, state.bang)
    }
    if (state.hover) {
      this.drawHover(state.hover, camera, close)
    }
    this.pairEdge = this.pairEdgeFor(camera, state, alpha)
    if (this.pairEdge !== null) {
      drawEdgeChevron(fb, this.pairEdge, C.starYellow, alpha * PAIR_EDGE_ALPHA)
    }
    if (state.selected) {
      this.drawSelected(state.selected, camera, state.realTime, close)
    }
    if (clouds !== null) {
      clouds.finish()
    } else if (state.opening !== undefined) {
      this.drawHotFallback(state.opening, grain)
      this.drawBangFlash(state.opening.bangFlash, grain)
    }
    this.bloom.process(fb, 1)
    for (let k = 0; k < this.tintMarks.length; k += 2) {
      fb.set(this.tintMarks[k], this.tintMarks[k + 1], C.ice)
    }
  }

  private drawFirstLight(camera: Camera, pose: FirstLightPose, clouds: CloudLayer | null, grain: number): void {
    const alpha = firstLightAlpha(pose.age)
    if (alpha <= 0) {
      return
    }
    const sx = camera.worldToScreenX(pose.x)
    const sy = camera.worldToScreenY(pose.y)
    if (clouds !== null) {
      clouds.setSpot(sx, sy, FIRST_LIGHT_RADIUS_PX / ART_SCALE, alpha, FIRST_LIGHT_RGB)
    } else {
      this.ditherGlow(sx, sy, FIRST_LIGHT_RADIUS_PX / ART_SCALE, C.starPale, alpha, grain)
    }
    const edge = edgeCrossing(camera.viewW / 2, camera.viewH / 2, sx, sy, EDGE_INSET_PX, EDGE_INSET_PX, camera.viewW - EDGE_INSET_PX, camera.viewH - EDGE_INSET_PX)
    if (edge !== null) {
      this.drawFirstLightChevron(edge, alpha)
    }
    const px = Math.round(sx)
    const py = Math.round(sy)
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const centre = dx === 0 && dy === 0
        fadeSet(this.fb, px + dx, py + dy, C.starPale, centre ? Math.min(1, alpha * 2) : alpha)
      }
    }
    this.fb.emit(px, py, C.starPale, alpha * FIRST_LIGHT_STAR_EMIT)
  }

  private drawHotFallback(look: OpeningLook, grain: number): void {
    if (look.hot.a <= 0) {
      return
    }
    const { fb } = this
    const coverage = look.hot.a
    for (let y = 0; y < fb.height; y++) {
      for (let x = 0; x < fb.width; x++) {
        if (coverage >= SOLID_COVER || coverage > frameHash(x, y, grain)) {
          fb.set(x, y, stepIndex(HOT_RAMP, look.cool, x, y, grain))
        }
      }
    }
  }

  private drawBangFlash(alpha: number, grain: number): void {
    if (alpha < BANG_FLASH_PEAK * FLASH_SOLID_MIN) {
      return
    }
    const { fb } = this
    const t = 1 - alpha / BANG_FLASH_PEAK
    for (let y = 0; y < fb.height; y++) {
      for (let x = 0; x < fb.width; x++) {
        fb.set(x, y, stepIndex(BANG_FLASH_RAMP, t, x, y, grain))
      }
    }
  }

  private drawFirstLightChevron(mark: EdgeCrossing, alpha: number): void {
    if (alpha < FIRST_LIGHT_CHEVRON_MIN_ALPHA) {
      return
    }
    const px = Math.round(mark.x)
    const py = Math.round(mark.y)
    const nx = -mark.dy
    const ny = mark.dx
    for (let k = 0; k <= FIRST_LIGHT_CHEVRON_PX; k++) {
      const bx = px - mark.dx * k
      const by = py - mark.dy * k
      for (const side of [1, -1]) {
        this.fb.set(Math.round(bx + nx * k * side), Math.round(by + ny * k * side), C.starPale)
      }
    }
    this.fb.set(px, py, C.starPale)
  }

  private ditherGlow(cx: number, cy: number, radius: number, index: number, strength: number, grain: number): void {
    const { fb } = this
    const x0 = Math.max(0, Math.floor(cx - radius))
    const x1 = Math.min(fb.width - 1, Math.ceil(cx + radius))
    const y0 = Math.max(0, Math.floor(cy - radius))
    const y1 = Math.min(fb.height - 1, Math.ceil(cy + radius))
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx
        const t = 1 - Math.sqrt(dx * dx + dy * dy) / radius
        if (t > 0 && strength * t * t * (3 - 2 * t) > frameHash(x, y, grain)) {
          fb.set(x, y, index)
        }
      }
    }
  }

  private collectSystems(view: BodyView, camera: Camera, alpha: number): void {
    this.activeCount = 0
    this.systemVisibility.systemVisible = false
    this.systemVisibility.habitableVisible = false
    this.systemVisibility.lavaVisible = false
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
      const full = this.resolveSystem(sysId)
      const spec = visibleSpec(full, view.sysMask ? view.sysMask[i] : 0, view.sysCut ? view.sysCut[i] : 0)
      const starId = view.id ? view.id[i] : i
      const pair = pairAt(this.worldSeed, view, i, starId)
      const reachWorld = pair !== null && pair.regime !== 'close' ? Math.max(systemReachWorld(full), companionRadius(pair)) : systemReachWorld(full)
      const reach = reachWorld * camera.zoom + SYSTEM_SCREEN_MARGIN_PX
      if (sx + reach < 0 || sx - reach > vw || sy + reach < 0 || sy - reach > vh) {
        continue
      }
      const mass = view.mass ? view.mass[i] : ACCRETION.starMass
      const dist = Math.hypot(sx - vw / 2, sy - vh / 2)
      this.offer(i, id, sysId, sx, sy, dist, spec, full, mass, pair)
    }
    let withPlanets = false
    for (let k = 0; k < this.activeCount; k++) {
      withPlanets = withPlanets || this.active[k].spec.planets.length > 0
    }
    this.systemVisibility.systemVisible = withPlanets && alpha >= 0.5
  }

  private offer(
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
  ): void {
    if (this.activeCount === SYSTEM_DRAW_CAP && dist >= this.active[SYSTEM_DRAW_CAP - 1].dist) {
      return
    }
    let k = this.activeCount < SYSTEM_DRAW_CAP ? this.activeCount : SYSTEM_DRAW_CAP - 1
    if (this.activeCount < SYSTEM_DRAW_CAP) {
      this.activeCount++
    }
    let slot = this.active[k]
    while (k > 0 && this.active[k - 1].dist > dist) {
      this.active[k] = this.active[k - 1]
      k--
    }
    this.active[k] = slot
    slot.index = index
    slot.id = id
    slot.sysId = sysId
    slot.sx = sx
    slot.sy = sy
    slot.dist = dist
    slot.spec = spec
    slot.full = full
    slot.mass = mass
    slot.pair = pair
    slot.light = habitabilityLight(mass, pair)
  }

  private drawSystemFronts(camera: Camera, state: SceneState, alpha: number, close: number): void {
    const labelled = alpha >= SYSTEM_LABEL_MIN_ALPHA && close >= LABEL_MIN_CLOSE_ALPHA && state.labelStarId !== undefined
    this.labelCandidates.length = 0
    for (let k = 0; k < this.activeCount; k++) {
      const sys = this.active[k]
      const isLabelled = labelled && sys.id === state.labelStarId
      if (isLabelled) {
        this.labelCandidates.length = 0
      }
      const named = isLabelled && this.nameSystem !== null ? this.nameSystem(sys.sysId, sys.id) : null
      const spec = named === null ? sys.spec : namedVisible(sys.spec, sys.full, named)
      drawSystemFront(this.fb, sys.sx, sys.sy, camera.zoom, spec, sys.light, state.systemTime ?? 0, alpha * this.systemDim(sys, state), {
        emissive: true,
        labels: isLabelled ? this.labelCandidates : null,
        visibility: this.systemVisibility,
        gapSpec: named === null ? sys.full : named,
        pair: sys.pair,
        skipPlanet: state.close !== undefined && sys.id === state.close.starId ? state.close.planetIndex : undefined,
      })
    }
    this.systemLabels = labelled && this.labelCandidates.length > 0 ? placeLabels(this.labelCandidates) : []
  }

  private pairEdgeFor(camera: Camera, state: SceneState, alpha: number): PairEdgeMark | null {
    if (state.focusStarId === undefined || alpha < SYSTEM_PAIR_MIN_ALPHA) {
      return null
    }
    for (let k = 0; k < this.activeCount; k++) {
      const sys = this.active[k]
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
      const free = clampToFree(hit.x, hit.y, { left: EDGE_INSET_PX, top: EDGE_INSET_PX, right: camera.viewW - EDGE_INSET_PX, bottom: camera.viewH - EDGE_INSET_PX }, this.freeBoxes, PAIR_CLEAR_PAD_PX)
      return free === null ? null : { ...hit, x: free.x, y: free.y, massSuns: sys.pair.mB / GAME_MASS_PER_SUN }
    }
    return null
  }

  private drawSelected(marker: BodyMarker, camera: Camera, realTime: number, close: number): void {
    if (close <= 0) {
      return
    }
    const { fb } = this
    const cx = camera.worldToScreenX(marker.x)
    const cy = camera.worldToScreenY(marker.y)
    const pulse = Math.round(Math.sin(realTime * BRACKET_PULSE_RATE))
    const reach = markerReachPx(markerPx(marker, camera), BRACKET_PAD, BRACKET_MIN_REACH) + pulse
    for (let sy = -1; sy <= 1; sy += 2) {
      for (let sx = -1; sx <= 1; sx += 2) {
        const cornerX = Math.round(cx + sx * reach)
        const cornerY = Math.round(cy + sy * reach)
        for (let k = 0; k < BRACKET_LENGTH; k++) {
          fadeSet(fb, cornerX - sx * k, cornerY, C.ice, close)
          fadeSet(fb, cornerX, cornerY - sy * k, C.ice, close)
        }
      }
    }
  }

  private drawHover(marker: BodyMarker, camera: Camera, close: number): void {
    if (close <= 0) {
      return
    }
    const radius = markerReachPx(markerPx(marker, camera), HOVER_PAD, HOVER_MIN_REACH)
    ring(
      this.fb,
      camera.worldToScreenX(marker.x),
      camera.worldToScreenY(marker.y),
      radius - RING_HALF_THICKNESS,
      radius + RING_HALF_THICKNESS,
      C.steel,
      HOVER_DENSITY * close,
    )
  }

  private systemDim(sys: ActiveSystem, state: SceneState): number {
    return focusDimFor(sys.id, state.focusStarId)
  }

  private drawGlows(galaxies: readonly Galaxy[], camera: Camera, mix: number, clouds: CloudLayer | null, redshift?: number): void {
    for (let k = 0; k < galaxies.length; k++) {
      const g = galaxies[k]
      if (g.count < MIN_MEMBERS || g.established === false) {
        continue
      }
      const cx = camera.worldToScreenX(g.cx)
      const cy = camera.worldToScreenY(g.cy)
      const sigma = Math.max(GLOW_MIN_SIGMA_PX, g.radius * camera.zoom * GLOW_RADIUS_SCALE)
      const amount = mix * GLOW_GAIN * Math.log1p(g.stellarMass / GLOW_MASS_REF)
      const base = g.morph === 'ELLIPTICAL' ? WARM_WHITE : BLUER_WHITE
      if (clouds !== null) {
        const tint = redshift === undefined ? base : shiftedTint(base, Math.hypot(g.cx - camera.x, g.cy - camera.y), redshift)
        clouds.depositBlob(cx / CLOUD_FACTOR, cy / CLOUD_FACTOR, sigma / CLOUD_FACTOR, tint[0], tint[1], tint[2], amount)
      } else {
        this.dotGlow(cx, cy, sigma, amount)
      }
    }
  }

  private dotGlow(cx: number, cy: number, sigma: number, amount: number): void {
    const { fb } = this
    const s = Math.min(sigma, GLOW_DOT_MAX_SIGMA)
    const reach = GLOW_CUTOFF_SIGMA * s
    const x0 = Math.max(0, Math.floor(cx - reach))
    const x1 = Math.min(fb.width - 1, Math.ceil(cx + reach))
    const y0 = Math.max(0, Math.floor(cy - reach))
    const y1 = Math.min(fb.height - 1, Math.ceil(cy + reach))
    const inv = 1 / (2 * s * s)
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx
        const p = Math.min(1, amount * Math.exp(-(dx * dx + dy * dy) * inv))
        if (p > 0) {
          fadeSet(fb, x, y, C.starPale, p)
        }
      }
    }
  }

  private drawBodies(
    view: BodyView,
    camera: Camera,
    realTime: number,
    focusStarId: number | undefined,
    starDim: number,
    systemAlpha: number,
    systemTime: number,
    starAlpha: number,
  ): void {
    const { fb } = this
    for (let i = 0; i < view.count; i++) {
      const kind = view.kind[i]
      if (kind === Kind.Dust || kind === Kind.DarkMatter || kind === Kind.Probe || kind === Kind.Halo) {
        continue
      }
      const lod = starAlpha < 1 && (kind !== Kind.Star || !isBrightStar(view, i)) ? starAlpha : 1
      if (lod <= 0) {
        continue
      }
      if (lod < 1 && kind !== Kind.Star && lod <= bayer(Math.floor(camera.worldToScreenX(view.x[i])), Math.floor(camera.worldToScreenY(view.y[i])))) {
        continue
      }
      const sx = camera.worldToScreenX(view.x[i])
      const sy = camera.worldToScreenY(view.y[i])
      const size = Math.max(1, view.radius[i] * camera.zoom)
      switch (kind) {
        case Kind.Star: {
          const starId = view.id ? view.id[i] : i
          const dim = (focusDimFor(starId, focusStarId) === 1 ? 1 : starDim) * lod
          const pair = pairAt(this.worldSeed, view, i, starId)
          if (pair !== null && systemAlpha >= SYSTEM_PAIR_MIN_ALPHA) {
            drawPairSuns(fb, sx, sy, camera.zoom, pair, size, realTime, starId, systemTime, dim)
          } else if (pair !== null) {
            drawPairDot(fb, sx, sy, size, pair, realTime, starId, dim)
          } else if (view.flags && view.flags[i] & Flag.Giant) {
            drawGiant(fb, sx, sy, size, view.life ? view.life[i] : 0, realTime, starId, dim)
          } else {
            drawStar(fb, sx, sy, size, view.mass ? view.mass[i] : ACCRETION.starMass, realTime, starId, dim)
          }
          if (lod >= 1 && this.tint?.has(starId)) {
            this.tintMarks.push(Math.floor(sx), Math.floor(sy))
          }
          break
        }
        case Kind.WhiteDwarf:
          drawWhiteDwarf(fb, sx, sy)
          break
        case Kind.NeutronStar:
          drawPulsar(fb, sx, sy, view.id ? view.id[i] : i, realTime)
          break
        case Kind.Planet:
          if (view.flags && view.flags[i] & Flag.Rogue) {
            drawRogue(fb, sx, sy)
          } else {
            fillCircle(fb, sx, sy, size, C.ocean)
          }
          break
        case Kind.BlackHole: {
          const holeRadius = blackHoleRadiusPx(size)
          fillCircle(fb, sx, sy, holeRadius, C.void)
          circle(fb, sx, sy, holeRadius + 1, C.starPale)
          break
        }
        case Kind.Comet:
          fillCircle(fb, sx, sy, size, C.ice)
          break
      }
    }
  }

  private drawSingularity(camera: Camera, t: number, look: SingularityLook | undefined): void {
    const { fb } = this
    const cx = camera.worldToScreenX(0)
    const cy = camera.worldToScreenY(0)
    const gather = look?.gather ?? 0
    const hover = look?.hover ?? 0
    const rings = look?.rings ?? singularityRings(t / IDLE_RING_PERIOD, 0, false)

    ditherCircle(fb, cx, cy, SINGULARITY_DITHER_RADIUS, C.void, C.starWhiteBlue, 0.45)
    const discStrength = 1.4 + 0.5 * Math.sin(t * 2.1)
    const glow = (discStrength + (3 - discStrength) * gather) * (1 + SINGULARITY_HOVER_GLOW * hover)
    emitDisc(fb, cx, cy, SINGULARITY_DISC_RADIUS, C.starWhiteBlue, glow * (1 - hover))
    emitDisc(fb, cx, cy, SINGULARITY_DISC_RADIUS, C.white, glow * hover)
    fillCircle(fb, cx, cy, SINGULARITY_CORE_RADIUS, C.white)

    const idleOrbit = SINGULARITY_SPARKLE_BASE + Math.sin(t * 1.3)
    const orbit = idleOrbit + (1 - idleOrbit) * gather
    const spin = t * (0.7 + 4 * gather)
    for (let k = 0; k < SPARKLE_COUNT; k++) {
      const angle = spin + (k * Math.PI) / 2
      fb.set(Math.round(cx + Math.cos(angle) * orbit), Math.round(cy + Math.sin(angle) * orbit), C.ice)
    }

    for (const r of rings) {
      const radius = r.radius * (1 - 0.5 * gather)
      ring(fb, cx, cy, radius - RING_HALF_THICKNESS, radius + RING_HALF_THICKNESS, C.cyan, r.density)
    }
  }

  private drawBang(camera: Camera, look: BangLook): void {
    const { fb } = this
    const cx = camera.worldToScreenX(0)
    const cy = camera.worldToScreenY(0)
    if (look.glow !== null && look.glow.radius > 0 && look.glow.strength > 0) {
      emitDisc(fb, cx, cy, look.glow.radius, C.starWhiteBlue, look.glow.strength)
    }
    for (const r of look.rings) {
      ring(fb, cx, cy, r.radius - r.thickness / 2, r.radius + r.thickness / 2, C.ice, r.density)
    }
  }
}
