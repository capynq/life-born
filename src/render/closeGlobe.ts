import type { RingSpec } from '../surface/rings'
import type { Climate, Surface } from '../surface/types'
import { buildLightCells, ORBIT_BACK, ORBIT_FRONT, type BodyOverlay, type LightCells, type OrbitSprite, type PaintLayer, type SurfaceLayer } from '../surface/overlay'
import { TAU, lockedRotation, type GlobeLight } from './globe'
import { detailWidthFor, GlobeDetail, type DetailMap } from './globeDetail'
import type { Framebuffer } from './framebuffer'
import type { PortraitSurface } from './surfaceSlot'
import { blankShading, closeLightInto, NO_BYTES, NO_CELLS, type Shading } from './closeGlobeShade'
import { buildTable, fillTable, makeTable, tableCount, type SpriteTable } from './closeGlobeTable'
import { blit, newSpriteBuffers, type SpriteBuffers } from './closeGlobeSprite'
import { homeRingPass, orbitPass } from './closeGlobeOrbit'
import { ringInto, ringOuterE, ringPass } from './closeGlobeRing'
import { cloudClock, skyStep, turnsOfStep } from './relief/cloudClock'
import { driftAt, driftClock, type DriftNow } from './relief/deckDrift'
import { GroundView } from './relief/groundView'
import { landOf } from './relief/landCodes'
import { reliefLookOf, type ReliefLook } from './relief/reliefLook'
import { ShadedGround } from './shadedGround'
import { isCloudWorld } from '../surface/morphPlan'
import { sameKey, type FrameKey } from './closeGlobeKey'
import { marksGlobe, projectGlobeCell, WorldGlobeLayer, type WorldPaintSource } from './worldGlobe'
import type { WorldMap } from './worldMap'
import type { ColonyLook } from './colonies/colonyRule'
import { ColonyView } from './colonies/colonyView'
import type { LivingLayer } from './living/livingLayer'
import { fieldsLayerOf } from './towns/townFields'
import { TownLights } from './towns/townLights'
import { NO_TOWNS, townSitesOf } from './towns/townSites'
import { FIELDS_REST } from './towns/towns.constants'
import type { Projected } from './worldMarks'

export { closeLightInto } from './closeGlobeShade'

const SEASON_STEPS = 360
const EMISSIVE_REF_R = 21
const ZOOM_BAKE_R = 130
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
  /* How far the winds of a cloud deck have run; the page's own clock when absent. */
  drift?: number
  /* How far the clouds have slid round, in turns; the page's own clock when absent. */
  sky?: number
  /* A home world's Countries or Cities view (LB-124 W4); absent, or the Natural view, paints nothing but a war's quiet marks (LB-133), and its towns light the night. */
  world?: WorldPaintSource
  /* A picture taken for its colours between the ones shown (closeBodyRig.ts): it leaves the towns and their fields as the last one shown had them. */
  sample?: boolean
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
  /* A home world's map as the page holds it, for the sizes and moments its view is not handed over (the system view, a neighbour): the same towns at all of them. */
  home: WorldMap | null = null
  /* What a people from elsewhere has built on it (LB-143). */
  colony: ColonyLook | null = null
  /* What happens on the world (LB-142), drawn over it each frame; none for a globe that shows the world alone. */
  living: LivingLayer | null = null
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
  readonly shaded = new ShadedGround()
  private key: FrameKey | null = null
  private bodyVersion = 0
  private builtFor: readonly SurfaceLayer[] | undefined = undefined
  private builtCount = -1
  private lightCells: LightCells | null = null
  private paintSet: readonly PaintLayer[] = NO_PAINT
  private orbits: readonly OrbitSprite[] = NO_ORBITS
  private readonly ground = new GroundView()
  private readonly drift: DriftNow = { step: 0, a: 0, b: 0, shareA: 1 }
  private readonly worldLayer = new WorldGlobeLayer()
  private readonly towns = new TownLights()
  private readonly colonies = new ColonyView()
  private fields: PaintLayer | null = null
  /* The map its towns and fields were last read from, the detail those fields lie on, and the draws since they changed. */
  private known: WorldMap | null = null
  private fieldsOn: GlobeDetail | null = null
  private fieldsRest = 0
  private landPaint: readonly PaintLayer[] = NO_PAINT
  private ditherFrom = 0
  private cloudFrom = 0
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
    const sample = options.sample === true
    const known = this.knownFor(surface, options)
    const map = this.mapFor(surface, climate, R, known, sample)
    const look = this.groundFor(this.detail?.bestSurface ?? surface, this.detail?.bestClimate ?? climate, R)
    const day = slot.day
    const ring = surface.rings ?? null
    const half = Math.ceil(Math.max(R + 1, ring === null ? 0 : ringOuterE(ring, R) * R)) + 2
    const ix = Math.round(cx) - half
    const iy = Math.round(cy) - half

    const view = wrapTurns(options.viewLon ?? 0)
    const spin = slot.locked ? lockedRotation(light) : (TAU * time) / day
    const rotQ = Math.round((spin + view) * R)
    driftAt(this.drift, look.windy ? options.drift ?? driftClock.phase : 0, R)
    const angleQ = Math.round((Math.atan2(light.y, light.x) * 180) / Math.PI / LIGHT_QUANTUM_DEG)
    const season = Math.round(slot.orbitSeasonAt(time) * SEASON_STEPS)
    const clouds = look.sky !== null && (options.clouds ?? true)
    const companion = options.companion ?? null
    const compAmt = companion === null ? 0 : Math.round(saturate(Math.max(0, companion.strength)) * COMPANION_QUANT)
    const compAngle = compAmt === 0 || companion === null ? 0 : Math.round((Math.atan2(companion.y, companion.x) * 180) / Math.PI / LIGHT_QUANTUM_DEG)
    const cloud = clouds ? skyStep(options.sky ?? cloudClock.turns, R) : -1
    const world = options.world !== undefined && known === options.world.map && marksGlobe(options.world) ? options.world : undefined
    if (!sample) {
      this.towns.update(world !== undefined && world.view !== 'natural' ? null : townSitesOf(climate, known, surface.cols, surface.rows, surface.seed) ?? NO_TOWNS, surface.seed, R)
      this.colonies.update(surface, climate, this.colony, slot.locked)
    }
    const key: FrameKey = {
      surface,
      climate,
      layers: this.builtFor,
      body: this.bodyVersion,
      axial: slot.tilt,
      R,
      half,
      rot: rotQ,
      drift: this.drift.step,
      angle: angleQ,
      season,
      cloud,
      overlay: this.overlayVersion,
      level: map.width,
      code: map.code,
      phaseX: ix & 3,
      phaseY: iy & 3,
      compAngle,
      compAmt,
      dim: options.ambient === undefined ? 100 : Math.round(Math.min(1, Math.max(0, options.ambient)) * 100),
      world: world === undefined ? 0 : this.worldLayer.follow(world, R, sample),
      towns: this.towns.stamp,
      colony: this.colonies.stamp,
      ground: this.ground.stamp,
    }
    let rendered = false
    if (!sameKey(this.key, key)) {
      this.carryDither(key)
      const table = this.geometryFor(R, half)
      this.render(table, surface, climate, map, look, ring, key, world)
      this.key = world !== undefined && this.worldLayer.rough ? { ...key, world: -1 } : key
      rendered = true
      this.stats.renders++
    }
    const hasOrbits = this.orbits.length > 0
    const homeRing = climate?.orbits
    const ox = Math.round(cx)
    const oy = Math.round(cy)
    this.drawnX = ox
    this.drawnY = oy
    const glow = Math.min(1, Math.max(EMISSIVE_MIN, EMISSIVE_REF_R / R))
    if (hasOrbits) {
      orbitPass(fb, this.orbits, ox, oy, R, time, ORBIT_BACK, glow)
    }
    if (homeRing !== undefined) {
      homeRingPass(fb, homeRing, ox, oy, R, time, ORBIT_BACK)
    }
    blit(fb, ix, iy, this.buf)
    if (!sample && options.ambient === undefined) {
      this.living?.draw(fb, { surface, climate, look, facts: slot.facts, locked: slot.locked, s: this.sh, buf: this.buf, half, halfY: half, ix, iy, clouds: this.ground.clouds, sky: options.sky, marked: world !== undefined })
    }
    this.towns.glow.shine(fb, this.buf, ix, iy)
    this.colonies.shine(fb, this.buf, ix, iy)
    this.stats.blits++
    world?.traffic?.draw(fb, this.sh, ox, oy, world.view)
    if (hasOrbits) {
      orbitPass(fb, this.orbits, ox, oy, R, time, ORBIT_FRONT, glow)
    }
    if (homeRing !== undefined) {
      homeRingPass(fb, homeRing, ox, oy, R, time, ORBIT_FRONT)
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
    const climate = slot.climateMap ?? undefined
    const detail = this.detailFor(surface, climate)
    this.takeFields(detail, surface, climate, this.knownFor(surface, options))
    detail.setPaint(this.landPaint, this.bodyVersion)
    if (!isCloudWorld(surface)) {
      detail.request(detailWidthFor(R))
    }
    detail.bakeAll()
    this.ground.settle(reliefLookOf(surface, detail.bestClimate), R)
    this.living?.settle()
    this.towns.settle()
    this.worldLayer.settle()
    this.colonies.settle(surface, climate, this.colony, slot.locked)
  }

  /* The ground's dither rides along as it turns and stands still while the size changes, so it never crawls over the relief. */
  private carryDither(next: FrameKey): void {
    const last = this.key
    if (last === null || last.surface !== next.surface) {
      this.ditherFrom = 0
      this.cloudFrom = 0
      return
    }
    if (last.R !== next.R) {
      this.cloudFrom += next.cloud - last.cloud
    }
    const step = next.rot - last.rot
    if (last.R !== next.R) {
      this.ditherFrom += step
    } else if (Math.abs(step) > Math.PI * next.R) {
      /* Past the end of a turn the angle starts over; the dither goes on by the pixel or two the ground really moved. */
      this.ditherFrom += step - Math.round(step - Math.sign(step) * TAU * next.R)
    }
  }

  /* What a world's ground or deck is drawn from (the state its map was baked from, so a change shows its map and its ground together), with one more slice of its finer levels made once the map itself is ready; a globe that fills the window while its size changes is dear enough to draw, so its ground waits until it rests. */
  private groundFor(surface: Surface, climate: Climate | undefined, R: number): ReliefLook {
    const look = reliefLookOf(surface, climate)
    const last = this.key?.R
    const zooming = R > ZOOM_BAKE_R && last !== undefined && last !== R
    this.ground.update(look, R, this.detail?.pending !== true && !zooming)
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
      this.layPaint()
      return
    }
    this.lightCells = buildLightCells(layers, count)
    this.paintSet = layers.filter((layer): layer is PaintLayer => layer.kind === 'paint')
    this.orbits = layers.flatMap((layer) => (layer.kind === 'orbit' ? layer.sprites : []))
    this.layPaint()
  }

  /* The map of the world shown, where the page holds one on this grid. */
  private knownFor(surface: Surface, options: CloseDrawOptions): WorldMap | null {
    const map = options.world?.map ?? this.home ?? (options.sample === true ? this.known : null)
    return map !== null && WorldGlobeLayer.fits(surface, map) ? map : null
  }

  /* A people's fields lie under whatever else is painted on the map. */
  private layPaint(): void {
    this.landPaint = this.fields === null ? this.paintSet : [this.fields, ...this.paintSet]
  }

  private takeFields(detail: GlobeDetail, surface: Surface, climate: Climate | undefined, known: WorldMap | null): void {
    const fields = fieldsLayerOf(surface, climate, known)
    this.known = known
    this.fieldsOn = detail
    if (fields !== this.fields) {
      this.fields = fields
      this.fieldsRest = 0
      this.layPaint()
    }
  }

  /* New fields begin a new bake, so they come with a new ground, or once the last bake is done and has rested: however fast the towns change, the ground settles between. */
  private mapFor(surface: Surface, climate: Climate | undefined, R: number, known: WorldMap | null, sample: boolean): DetailMap {
    const detail = this.detailFor(surface, climate, true)
    this.fieldsRest += sample ? 0 : 1
    if (detail !== this.fieldsOn || (!sample && ((known === null) !== (this.known === null) || (!detail.pending && this.fieldsRest > FIELDS_REST)))) {
      this.takeFields(detail, surface, climate, known)
    }
    detail.setPaint(this.landPaint, this.bodyVersion)
    const want = isCloudWorld(surface) ? 0 : detailWidthFor(R)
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
    map: DetailMap,
    look: ReliefLook,
    ring: RingSpec | null,
    key: FrameKey,
    world: WorldPaintSource | undefined,
  ): void {
    const R = key.R
    const laid = this.shaded.lay(this.buf, key)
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
    s.drift = this.drift
    s.W = map.width
    s.H = map.height
    s.code = map.code
    s.cols = surface.cols
    s.rows = surface.rows
    s.clouds = key.cloud >= 0
    s.cloudTurns = turnsOfStep(key.cloud, R)
    s.cloudRide = s.ride + this.cloudFrom - key.cloud
    s.heat = climate?.heat ?? 0
    s.splash = surface.splash
    s.glow = surface.glow
    s.emScale = Math.min(1, Math.max(EMISSIVE_MIN, EMISSIVE_REF_R / R))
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

    ringInto(s, ring)
    s.world = world === undefined ? null : this.worldLayer.prepare(this.buf, map, this.detail, surface, world, laid)
    this.shaded.shade(table, s, look, this.ground, this.buf, key, this.known !== null)
    const built = { s, buf: this.buf, half: key.half, halfY: key.half, clouds: s.clouds ? this.ground.clouds : null }
    this.towns.draw(built)
    this.colonies.draw(built)
    if (world !== undefined) {
      this.worldLayer.apply(s, this.buf, surface, world)
    }
    if (this.direct) {
      this.stats.directRenders++
    }
    if (ring !== null) {
      ringPass(ring, R, key.half, s, this.buf)
    }
  }
}

const landBy = (climate: Climate | undefined): Uint8Array | undefined => (climate === undefined ? undefined : landOf(climate))

function sameCells(a: Surface, ca: Climate | undefined, b: Surface, cb: Climate | undefined): boolean {
  return a.terrain === b.terrain && a.cols === b.cols && a.rows === b.rows && landBy(ca) === landBy(cb) && ca?.river === cb?.river && ca?.ramp === cb?.ramp && ca?.night === cb?.night
}
