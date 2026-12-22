import { cloudCover } from '../surface'
import { CELL_NIGHT, CELL_RAMP_FLAT } from '../surface/biomes'
import { TERRAIN_NIGHT, TERRAIN_RAMP_FLAT } from '../surface/terrain'
import { RING_TABLE_SIZE, ringTable, type RingSpec } from '../surface/rings'
import type { Climate, Surface } from '../surface/types'
import { buildLightCells, ORBIT_BACK, ORBIT_FRONT, type BodyOverlay, type LightCells, type OrbitSprite, type PaintLayer, type SurfaceLayer } from '../surface/overlay'
import { GIANT_CLASSES, GIANT_SHEAR, TAU, lockedRotation, type GlobeLight } from './globe'
import { detailWidthFor, GlobeDetail, type DetailMap } from './globeDetail'
import type { Framebuffer } from './framebuffer'
import type { PortraitSurface } from './surfaceSlot'
import { blankShading, closeLightInto, NO_BYTES, NO_CELLS, shadeSprite, type Shading } from './closeGlobeShade'
import { buildTable, fillTable, makeTable, tableCount, type SpriteTable } from './closeGlobeTable'
import { blit, ensureSprite, newSpriteBuffers, type SpriteBuffers } from './closeGlobeSprite'
import { orbitPass, stationPass } from './closeGlobeOrbit'
import { ringOuterE, ringPass } from './closeGlobeRing'
import { GroundView } from './relief/groundView'
import { reliefLookOf, type ReliefLook } from './relief/reliefLook'
import { shadeRelief } from './relief/reliefShade'
import { isCloudWorld } from '../surface/morphPlan'
import { sameKey, type FrameKey } from './closeGlobeKey'
import { projectGlobeCell, WorldGlobeLayer, type WorldPaintSource } from './worldGlobe'
import { hasWarMarks } from './worldWar'
import type { Projected } from './worldMarks'

export { closeLightInto } from './closeGlobeShade'
export { ringShadowed, RING_SHADOW } from './closeGlobeRing'

const CLOUD_BUCKETS_PER_DAY = 48
const SEASON_STEPS = 360
const EMISSIVE_REF_R = 21
const EMISSIVE_MIN = 0.25
const LIGHT_QUANTUM_DEG = 1
const COMPANION_CAP = 0.05
const COMPANION_QUANT = 1000

const LIGHT_SCRATCH: GlobeLight = { x: 0, y: 0, z: 0 }
const LIGHT_DIR_SCRATCH = { x: 0, y: 0 }
const COMP_LIGHT_SCRATCH: GlobeLight = { x: 0, y: 0, z: 0 }
const COMP_DIR_SCRATCH = { x: 0, y: 0 }
const NO_PAINT: readonly PaintLayer[] = []
const NO_ORBITS: readonly OrbitSprite[] = []

export interface CloseGlobeOptions {
  lut?: boolean
}

export interface CompanionLight {
  x: number
  y: number
  strength: number
}

export interface CloseDrawOptions {
  overlay?: BodyOverlay
  viewLon?: number
  clouds?: boolean
  companion?: CompanionLight | null
  ambient?: number
  /* A home world's Countries or Cities view (LB-124 W4); absent, or the Natural view, paints nothing but a war's quiet marks (LB-133). */
  world?: WorldPaintSource
}

export interface CloseGlobeStats {
  renders: number
  directRenders: number
  blits: number
  tableBuilds: number
}

/* A companion's strength climbs smoothly toward the cap instead of clipping at it, so a nearer companion always lights the night side a little more. */
function saturate(strength: number): number {
  return (COMPANION_CAP * strength) / (COMPANION_CAP + strength)
}

function wrapTurns(a: number): number {
  return a - TAU * Math.floor(a / TAU)
}

/* With an ambient strength below 1 the globe has no sun: each terrain climbs a short ladder of palette colours from its night colour toward its lowest day shade, as high as the strength allows at the point facing the light and falling off with a soft terminator, dithered between neighbouring steps. */
export class CloseGlobe {
  readonly stats: CloseGlobeStats = { renders: 0, directRenders: 0, blits: 0, tableBuilds: 0 }
  overlayVersion = 0
  private readonly useLut: boolean
  private detail: GlobeDetail | null = null
  private detailSource: Surface | null = null
  private detailClimate: Climate | undefined = undefined
  private table: SpriteTable | null = null
  private scratch: SpriteTable | null = null
  private direct = false
  private lastR = Number.NaN
  private readonly sh: Shading = blankShading()
  private readonly buf: SpriteBuffers = newSpriteBuffers()
  private key: FrameKey | null = null
  private bodyVersion = 0
  private builtFor: readonly SurfaceLayer[] | undefined = undefined
  private builtCount = -1
  private lightCells: LightCells | null = null
  private paintSet: readonly PaintLayer[] = NO_PAINT
  private orbits: readonly OrbitSprite[] = NO_ORBITS
  private readonly ground = new GroundView()
  private worldLayer: WorldGlobeLayer | null = null
  private ditherFrom = 0
  private drawnX = 0
  private drawnY = 0

  constructor(options: CloseGlobeOptions = {}) {
    this.useLut = options.lut !== false
  }

  draw(fb: Framebuffer, cx: number, cy: number, R: number, slot: PortraitSurface, light: { x: number; y: number }, time: number, options: CloseDrawOptions = {}): boolean {
    const surface = slot.current
    if (surface === null || !(R >= 1)) {
      return false
    }
    const climate = slot.climateMap ?? undefined
    this.prepareOverlay(options.overlay, surface)
    const map = this.mapFor(surface, climate, R)
    const look = this.groundFor(this.detail?.bestSurface ?? surface, this.detail?.bestClimate ?? climate, R)
    const day = slot.day
    const ring = surface.rings ?? null
    const half = Math.ceil(Math.max(R + 1, ring === null ? 0 : ringOuterE(ring, R) * R)) + 2
    const ix = Math.round(cx) - half
    const iy = Math.round(cy) - half

    const view = wrapTurns(options.viewLon ?? 0)
    const spin = slot.locked ? lockedRotation(light) : (TAU * time) / day
    const rotQ = Math.round((spin + view) * R)
    const shearRate = GIANT_CLASSES.has(surface.cls) ? (TAU / day) * GIANT_SHEAR * time : 0
    const shearQ = Math.round(shearRate * R)
    const angleQ = Math.round((Math.atan2(light.y, light.x) * 180) / Math.PI / LIGHT_QUANTUM_DEG)
    const season = Math.round(slot.orbitSeasonAt(time) * SEASON_STEPS)
    const clouds = options.clouds ?? true
    const companion = options.companion ?? null
    const compAmt = companion === null ? 0 : Math.round(saturate(Math.max(0, companion.strength)) * COMPANION_QUANT)
    const compAngle = compAmt === 0 || companion === null ? 0 : Math.round((Math.atan2(companion.y, companion.x) * 180) / Math.PI / LIGHT_QUANTUM_DEG)
    const cloud = climate === undefined || !clouds ? -1 : Math.floor((time / day) * CLOUD_BUCKETS_PER_DAY)
    const world = options.world !== undefined && (options.world.view !== 'natural' || hasWarMarks(options.world.war)) && WorldGlobeLayer.fits(surface, options.world.map) ? options.world : undefined
    const key: FrameKey = {
      surface,
      climate,
      layers: this.builtFor,
      body: this.bodyVersion,
      axial: slot.tilt,
      R,
      half,
      rot: rotQ,
      shear: shearQ,
      angle: angleQ,
      season,
      cloud,
      clouds,
      overlay: this.overlayVersion,
      level: map.width,
      code: map.code,
      phaseX: ix & 3,
      phaseY: iy & 3,
      compAngle,
      compAmt,
      dim: options.ambient === undefined ? 100 : Math.round(Math.min(1, Math.max(0, options.ambient)) * 100),
      world: world?.key ?? 0,
      ground: look === null ? 0 : this.ground.stamp,
    }
    let rendered = false
    if (!sameKey(this.key, key)) {
      this.carryDither(key)
      const table = this.geometryFor(R, half)
      this.render(table, surface, climate, this.detail?.bestClimate ?? climate, map, look, ring, key, day, time, world)
      this.key = world !== undefined && this.worldLayer?.rough === true ? { ...key, world: -1 } : key
      rendered = true
      this.stats.renders++
    }
    const hasOrbits = this.orbits.length > 0
    const stations = climate?.orbits
    const ox = Math.round(cx)
    const oy = Math.round(cy)
    this.drawnX = ox
    this.drawnY = oy
    const glow = Math.min(1, Math.max(EMISSIVE_MIN, EMISSIVE_REF_R / R))
    if (hasOrbits) {
      orbitPass(fb, this.orbits, ox, oy, R, time, ORBIT_BACK, glow)
    }
    if (stations !== undefined) {
      stationPass(fb, stations, ox, oy, R, time, ORBIT_BACK)
    }
    blit(fb, ix, iy, this.buf)
    this.stats.blits++
    world?.traffic?.draw(fb, this.sh, ox, oy, world.view)
    if (hasOrbits) {
      orbitPass(fb, this.orbits, ox, oy, R, time, ORBIT_FRONT, glow)
    }
    if (stations !== undefined) {
      stationPass(fb, stations, ox, oy, R, time, ORBIT_FRONT)
    }
    return rendered
  }

  /* Where a land cell of the globe last drawn sits in framebuffer pixels, with its facing and light (the city view, LB-133 step 5); null before a draw or on another grid. */
  cellOnScreen(cell: number, cols: number, rows: number, out: Projected): Projected | null {
    if (this.key === null || this.sh.cols !== cols || this.sh.rows !== rows || !(this.sh.R >= 1)) {
      return null
    }
    projectGlobeCell(this.sh, cols, rows, 0, cell, out)
    out.x += this.drawnX
    out.y += this.drawnY
    return out
  }

  /* The rotation of the globe last shaded, in turns. */
  get shownTurns(): number {
    return this.sh.rotTurns
  }

  settle(slot: PortraitSurface, R: number, options: CloseDrawOptions = {}): void {
    const surface = slot.current
    if (surface === null) {
      return
    }
    this.prepareOverlay(options.overlay, surface)
    const detail = this.detailFor(surface, slot.climateMap ?? undefined)
    detail.setPaint(this.paintSet, this.bodyVersion)
    detail.request(detailWidthFor(R))
    detail.bakeAll()
    if (!isCloudWorld(surface)) {
      this.ground.settle(reliefLookOf(surface, detail.bestClimate), R)
    }
  }

  /* The ground's dither rides along as it turns and stands still while the size changes, so it never crawls over the relief. */
  private carryDither(next: FrameKey): void {
    const last = this.key
    if (last === null || last.surface !== next.surface) {
      this.ditherFrom = 0
      return
    }
    const step = next.rot - last.rot
    if (last.R !== next.R) {
      this.ditherFrom += step
    } else if (Math.abs(step) > Math.PI * next.R) {
      /* Past the end of a turn the angle starts over; the dither goes on by the pixel or two the ground really moved. */
      this.ditherFrom += step - Math.round(step - Math.sign(step) * TAU * next.R)
    }
  }

  /* What a solid world's ground is drawn from (the state its map was baked from, so a change shows its map and its ground together), with one more slice of its finer levels made once the map itself is ready; null for a cloud world. */
  private groundFor(surface: Surface, climate: Climate | undefined, R: number): ReliefLook | null {
    if (isCloudWorld(surface)) {
      return null
    }
    const look = reliefLookOf(surface, climate)
    this.ground.update(look, R, this.detail?.pending !== true)
    return look
  }

  private prepareOverlay(overlay: BodyOverlay | undefined, surface: Surface): void {
    const layers = overlay?.layers
    this.bodyVersion = overlay?.version ?? 0
    const count = surface.cols * surface.rows
    if (layers === this.builtFor && count === this.builtCount) {
      return
    }
    this.builtFor = layers
    this.builtCount = count
    if (layers === undefined) {
      this.lightCells = null
      this.paintSet = NO_PAINT
      this.orbits = NO_ORBITS
      return
    }
    this.lightCells = buildLightCells(layers, count)
    this.paintSet = layers.filter((layer): layer is PaintLayer => layer.kind === 'paint')
    this.orbits = layers.flatMap((layer) => (layer.kind === 'orbit' ? layer.sprites : []))
  }

  private mapFor(surface: Surface, climate: Climate | undefined, R: number): DetailMap {
    const detail = this.detailFor(surface, climate, true)
    detail.setPaint(this.paintSet, this.bodyVersion)
    const want = detailWidthFor(R)
    if (want > 0) {
      detail.request(want)
    }
    if (detail.pending) {
      detail.step()
    }
    return detail.best
  }

  /* A new map or climate of the same world keeps the shown map until its own is baked (and, while drawing, waits for a bake in flight to land first, so a world that changes step by step never falls back to the coarse map); one that paints the same cells reuses the detail as it is. */
  private detailFor(surface: Surface, climate: Climate | undefined, drawing = false): GlobeDetail {
    const detail = this.detail
    const source = this.detailSource
    if (detail === null || source === null || source.seed !== surface.seed) {
      this.detail = new GlobeDetail(surface, climate)
    } else if (source === surface && this.detailClimate === climate) {
      return detail
    } else if (sameCells(source, this.detailClimate, surface, climate)) {
      detail.adopt(surface, climate)
      this.detailSource = surface
      this.detailClimate = climate
      return detail
    } else if (drawing && detail.showingStale && detail.pending) {
      return detail
    } else {
      this.detail = new GlobeDetail(surface, climate, detail)
    }
    this.detailSource = surface
    this.detailClimate = climate
    return this.detail
  }

  private geometryFor(R: number, half: number): SpriteTable {
    const cached = this.table
    if (cached !== null && cached.R === R && cached.half === half) {
      this.direct = false
      return cached
    }
    const sameR = R === this.lastR
    this.lastR = R
    if (sameR && this.useLut) {
      this.table = buildTable(R, half)
      this.stats.tableBuilds++
      this.direct = false
      return this.table
    }
    this.table = null
    this.direct = true
    return this.scratchFor(R, half)
  }

  private scratchFor(R: number, half: number): SpriteTable {
    const count = tableCount(R, half)
    let scratch = this.scratch
    if (scratch === null || scratch.sx.length < count) {
      scratch = makeTable(count)
      this.scratch = scratch
    }
    fillTable(scratch, R, half)
    return scratch
  }

  private render(
    table: SpriteTable,
    surface: Surface,
    climate: Climate | undefined,
    painted: Climate | undefined,
    map: DetailMap,
    look: ReliefLook | null,
    ring: RingSpec | null,
    key: FrameKey,
    day: number,
    time: number,
    world: WorldPaintSource | undefined,
  ): void {
    const R = key.R
    ensureSprite(this.buf, 2 * key.half)
    const s = this.sh
    const angle = (key.angle * LIGHT_QUANTUM_DEG * Math.PI) / 180
    LIGHT_DIR_SCRATCH.x = Math.cos(angle)
    LIGHT_DIR_SCRATCH.y = Math.sin(angle)
    const light = closeLightInto(LIGHT_SCRATCH, LIGHT_DIR_SCRATCH, key.axial, key.season / SEASON_STEPS)
    s.R = R
    s.lx = light.x
    s.ly = light.y
    s.lz = light.z
    s.ambient = key.dim < 100 ? key.dim / 100 : 0
    s.phX = key.phaseX
    s.phY = key.phaseY
    s.ride = this.ditherFrom - key.rot
    s.rotTurns = key.rot / R / TAU
    s.shearAmp = key.shear === 0 ? 0 : key.shear / R / TAU
    s.W = map.width
    s.H = map.height
    s.code = map.code
    s.cols = surface.cols
    s.rows = surface.rows
    s.cloud = climate === undefined || !key.clouds ? undefined : cloudCover(surface, climate, time, day)
    s.ramp = painted === undefined ? TERRAIN_RAMP_FLAT : painted.ramp ?? CELL_RAMP_FLAT
    s.night = painted === undefined ? TERRAIN_NIGHT : painted.night ?? CELL_NIGHT
    s.heat = climate?.heat ?? 0
    s.splash = surface.splash
    s.glow = surface.glow
    s.hasCells = surface.splash !== undefined || surface.glow !== undefined
    s.atmosphere = surface.atmosphere
    s.paleSky = climate?.paleSky === true
    s.emScale = Math.min(1, Math.max(EMISSIVE_MIN, EMISSIVE_REF_R / R))
    s.rimW = Math.max(1, R / 40)
    s.lightOn = this.lightCells !== null
    s.lAlways = this.lightCells?.always ?? NO_CELLS
    s.lAlwaysCol = this.lightCells?.alwaysColour ?? NO_BYTES
    s.lNight = this.lightCells?.night ?? NO_CELLS
    s.lNightCol = this.lightCells?.nightColour ?? NO_BYTES
    if (key.compAmt > 0) {
      const ca = (key.compAngle * LIGHT_QUANTUM_DEG * Math.PI) / 180
      COMP_DIR_SCRATCH.x = Math.cos(ca)
      COMP_DIR_SCRATCH.y = Math.sin(ca)
      const comp = closeLightInto(COMP_LIGHT_SCRATCH, COMP_DIR_SCRATCH, key.axial, key.season / SEASON_STEPS)
      s.cx = comp.x
      s.cy = comp.y
      s.cz = comp.z
      s.compAmt = key.compAmt / COMPANION_QUANT
    } else {
      s.compAmt = 0
    }

    s.ringOn = ring !== null
    if (ring !== null) {
      s.ringTable = ringTable(ring)
      s.ringInner = ring.inner
      s.ringOuter = ring.outer
      s.ringScale = (RING_TABLE_SIZE - 1) / (ring.outer - ring.inner)
      s.ringNy = -Math.sin(ring.tilt)
      s.ringNz = Math.cos(ring.tilt)
    }
    const layer = world === undefined ? null : (this.worldLayer ??= new WorldGlobeLayer())
    s.world = layer === null || world === undefined ? null : layer.prepare(this.buf, map, this.detail, surface, world)
    if (look === null) {
      shadeSprite(table, s, this.buf)
    } else {
      shadeRelief(table, s, look, this.ground, this.buf)
    }
    if (layer !== null && world !== undefined) {
      layer.apply(s, this.buf, surface, world)
    }
    if (this.direct) {
      this.stats.directRenders++
    }
    if (ring !== null) {
      ringPass(ring, R, key.half, s, this.buf)
    }
  }
}

function sameCells(a: Surface, ca: Climate | undefined, b: Surface, cb: Climate | undefined): boolean {
  return a.terrain === b.terrain && a.cols === b.cols && a.rows === b.rows && ca?.shade === cb?.shade && ca?.river === cb?.river && ca?.ramp === cb?.ramp && ca?.night === cb?.night
}

export const closeGlobe = new CloseGlobe()
