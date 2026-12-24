import { DiscStill, discStep } from '../render/birthDisc/discStill'
import type { LoneDisc } from '../render/birthDisc/loneBook'
import { Bloom } from '../render/bloom'
import { drawGlobe, lockedRotation, type GlobeOptions } from '../render/globe'
import { cloudClock, skyStep } from '../render/relief/cloudClock'
import { driftAt, driftClock, type DriftNow } from '../render/relief/deckDrift'
import { groundWidthFor } from '../render/relief/bakeBudget'
import { bakeSlice } from '../render/relief/groundBake'
import { GroundView } from '../render/relief/groundView'
import { reliefLookOf } from '../render/relief/reliefLook'
import { LivingLayer } from '../render/living/livingLayer'
import { Framebuffer } from '../render/framebuffer'
import { C } from '../render/palette'
import { Presenter } from '../render/present'
import { PortraitSurface } from '../render/surfaceSlot'
import { MorphSurface } from '../render/morphSlot'
import { DEFAULT_TILT } from '../render/globe'
import type { ColonyLook } from '../render/colonies/colonyRule'
import { ColonyView } from '../render/colonies/colonyView'
import type { WorldPaintSource } from '../render/worldGlobe'
import type { WorldMap } from '../render/worldMap'
import { cellAt, WorldPortraitLayer } from '../render/worldPortrait'
import { artCanvas, PORTRAIT_ART } from './artUnit'
import { MorphNote } from './morphNote'
import { runFor } from './runFor'
import { axialTiltRad, planetSeed, type Climate } from '../surface'
import { NEUTRAL_LOOK, type PlanetLook } from '../surface/look'
import { isCloudWorld } from '../surface/morphPlan'
import type { PlanetClass, PlanetSpec } from '../systems/types'

export { PortraitSurface }

export interface Vec2 {
  x: number
  y: number
}

export interface OffsetLike {
  dx: number
  dy: number
}

export const PORTRAIT_ART_SIZE = 48
export const PORTRAIT_RADIUS = 21
/* The info card's portrait (LB-127): more art pixels at the HUD's unit, the globe at the same share of the frame. */
export const CARD_PORTRAIT_ART = PORTRAIT_ART

const PORTRAIT_FPS = 30
const FRAME_MS = 1000 / PORTRAIT_FPS
const BLOOM_FACTOR = 4
const TAU = 2 * Math.PI
const DEFAULT_LIGHT: Readonly<Vec2> = { x: -1, y: 0 }

export function portraitLightInto(out: Vec2, offset: OffsetLike): Vec2 {
  const len = Math.hypot(offset.dx, offset.dy)
  if (len === 0) {
    out.x = DEFAULT_LIGHT.x
    out.y = DEFAULT_LIGHT.y
    return out
  }
  out.x = -offset.dx / len
  out.y = -offset.dy / len
  return out
}

export function portraitLight(offset: OffsetLike): Vec2 {
  return portraitLightInto({ x: 0, y: 0 }, offset)
}

export function portraitRotation(gameTime: number, day: number): number {
  return (TAU * gameTime) / day
}

/* What a home world's view draws besides its map: another picture when it changes. */
const paintOf = (world: WorldPaintSource | undefined): string => (world === undefined ? '' : `${world.view}|${world.war?.key ?? 0}`)

export class PlanetPortrait {
  readonly canvas: HTMLCanvasElement
  private readonly presenter: Presenter
  private readonly bloom = new Bloom(BLOOM_FACTOR)
  private readonly fb: Framebuffer
  private readonly center: number
  /* A world's radius with nothing round it, and as last drawn: smaller beside its birth disc. */
  private readonly radius: number
  private drawnRadius: number
  private readonly disc = new DiscStill()
  private lastDisc = -1
  private readonly slot = new MorphSurface()
  private making: { key: string; slices: ReturnType<MorphSurface['makeSlices']> } | null = null
  readonly note = new MorphNote()
  private readonly ground = new GroundView()
  private readonly colonies = new ColonyView()
  private lastColony = 0
  /* What a people from elsewhere has built on the world it shows. */
  colony: ColonyLook | null = null
  private readonly globeOptions: GlobeOptions = { rotation: 0, lightDir: { x: 0, y: 0 }, clouds: true, ground: this.ground, colony: this.colonies }
  readonly living = new LivingLayer()
  private lastLiving = 0
  private once = false
  private planet: PlanetSpec | null = null
  private lone: LoneDisc | null | undefined = undefined
  private tilt = 0
  private dirty = true
  private lastClimate: Climate | null = null
  private lastMs = Number.NEGATIVE_INFINITY
  private lastRotation = Number.NaN
  private readonly drift: DriftNow = { step: 0, a: 0, b: 0, shareA: 1 }
  private lastDrift = 0
  private lastSky = 0
  private lastLightX = Number.NaN
  private lastLightY = Number.NaN
  private gameTime = 0
  private world: WorldPaintSource | undefined = undefined
  private worldLayer: WorldPortraitLayer | null = null
  private drawnWorld = ''
  /* The world's map alone, under a Natural view: nothing is painted, its towns light the night. */
  private map: WorldMap | null = null
  /* A picture that turns on its own clock (look back, LB-124 W4b): its rotation in radians; null turns it with the planet's day. */
  spin: number | null = null

  /* `art` is the frame's size in art pixels, shown at the HUD's unit: the card's portrait, or a smaller picture (the Saved list's). */
  constructor(art: number = CARD_PORTRAIT_ART) {
    this.fb = new Framebuffer(art, art)
    this.center = art / 2
    this.radius = (PORTRAIT_RADIUS * art) / PORTRAIT_ART_SIZE
    this.drawnRadius = this.radius
    this.canvas = document.createElement('canvas')
    this.canvas.className = 'card-portrait'
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', 'Planet portrait')
    this.presenter = new Presenter(this.canvas)
    artCanvas(this.canvas, art)
  }

  /* Makes a world's ground and climate for at most `ms`, and says whether they are made, so that `show` finds them. */
  prepare(ms: number, planet: PlanetSpec, cls: PlanetClass, starSeed: number, planetIndex: number, tempK: number, look: PlanetLook = NEUTRAL_LOOK): boolean {
    const key = `${starSeed}|${planetIndex}|${cls}`
    if (this.making?.key !== key) {
      this.making = { key, slices: this.slot.makeSlices(() => this.slot.follow(planet, cls, starSeed, planetIndex, tempK, look), planet, cls, starSeed, planetIndex, tempK, 0, look) }
    }
    if (runFor(this.making.slices, ms).done !== true) {
      return false
    }
    this.making = null
    return true
  }

  /* Bakes the ground of the world it shows for at most `ms`, and says whether it is there, so that its first `frame` finds it. */
  prepareGround(ms: number): boolean {
    const surface = this.slot.current
    const until = performance.now() + ms
    while (surface !== null && bakeSlice(surface, groundWidthFor(this.radius))) {
      if (performance.now() >= until) {
        return false
      }
    }
    return true
  }

  /* `lone`: the birth disc of a giant with no star. */
  show(planet: PlanetSpec, cls: PlanetClass, starSeed: number, planetIndex: number, tempK: number, look?: PlanetLook, lone?: LoneDisc | null): void {
    this.planet = planet
    this.lone = lone
    this.tilt = axialTiltRad(planetSeed(starSeed, planetIndex))
    const before = this.slot.current
    if (this.slot.select(planet, cls, starSeed, planetIndex, tempK, this.orbitSeason(this.gameTime), this.tilt, look) !== before || this.slot.climateMap !== this.lastClimate) {
      this.lastClimate = this.slot.climateMap
      this.dirty = true
    }
    this.note.show(this.slot.morph?.latch ?? null)
  }

  /* A home world's view on the portrait (LB-124 W4), or none. */
  setWorld(world: WorldPaintSource | undefined): void {
    this.world = world?.view === 'natural' ? undefined : world
    const map = world?.map ?? null
    if (paintOf(this.world) !== this.drawnWorld || map !== this.map) {
      this.map = map
      this.dirty = true
    }
  }

  /* The land cell under an art pixel of the portrait as last drawn, -1 off the globe. */
  cellAtArt(ax: number, ay: number): number {
    const surface = this.slot.current
    if (surface === null || Number.isNaN(this.lastRotation)) {
      return -1
    }
    const tilt = this.globeOptions.tilt ?? DEFAULT_TILT
    return cellAt(Math.floor(ax), Math.floor(ay), this.center, this.center, this.drawnRadius, this.lastRotation, Math.cos(tilt), Math.sin(tilt), surface.cols, surface.rows)
  }

  /* Whether it shows a world wrapped in cloud, which has no clouds to put away. */
  get deck(): boolean {
    return this.slot.current !== null && isCloudWorld(this.slot.current)
  }

  get artSize(): number {
    return this.fb.width
  }

  /* A picture drawn a single time: its ground and clouds are made whole before it. */
  still(light: Vec2): void {
    const surface = this.slot.current
    if (surface !== null) {
      this.ground.settle(reliefLookOf(surface, this.slot.climateMap ?? undefined), this.radius)
      this.colonies.settle(surface, this.slot.climateMap ?? undefined, this.colony, this.slot.locked)
      this.once = true
      this.frame(0, light)
      this.once = false
    }
  }

  frame(gameTime: number, light: Vec2, nowMs: number = performance.now()): void {
    const surface = this.slot.current
    this.gameTime = gameTime
    if (surface === null || this.canvas.hidden) {
      return
    }
    if (this.slot.setSeason(this.orbitSeason(gameTime))) {
      this.lastClimate = this.slot.climateMap
      this.dirty = true
    }
    const rotation = this.spin ?? (this.slot.locked ? lockedRotation(light) : portraitRotation(gameTime, this.slot.day))
    const look = reliefLookOf(surface, this.slot.climateMap ?? undefined)
    const sky = look.sky !== null && this.world === undefined ? skyStep(cloudClock.turns, this.radius) : 0
    const drift = look.windy ? driftAt(this.drift, driftClock.phase, this.radius).step : 0
    this.colonies.update(surface, this.slot.climateMap ?? undefined, this.colony, this.slot.locked)
    const disc = this.lone !== undefined ? (this.lone?.step ?? -1) : this.planet === null ? -1 : discStep(this.planet)
    const moved = disc !== this.lastDisc || this.colonies.stamp !== this.lastColony || this.living.stepNow() !== this.lastLiving || drift !== this.lastDrift || sky !== this.lastSky || rotation !== this.lastRotation || light.x !== this.lastLightX || light.y !== this.lastLightY
    if (!this.dirty && !moved) {
      return
    }
    if (nowMs - this.lastMs < FRAME_MS) {
      return
    }
    const opts = this.globeOptions
    opts.rotation = rotation
    opts.drift = driftClock.phase
    opts.sky = cloudClock.turns
    opts.lightDir.x = light.x
    opts.lightDir.y = light.y
    opts.gameTime = gameTime
    opts.axialTilt = this.tilt
    opts.season = this.orbitSeason(gameTime)
    this.fb.clear(C.void)
    opts.clouds = this.world === undefined
    opts.towns = this.world === undefined
    opts.map = this.map
    opts.living = { layer: this.living, facts: this.slot.facts, locked: this.slot.locked, once: this.once }
    const globe = (r: number, rings: boolean): void => {
      opts.rings = rings
      drawGlobe(this.fb, this.fb.emissive, this.center, this.center, r, surface, opts, this.slot.climateMap ?? undefined)
    }
    if (this.lone !== undefined) {
      this.drawnRadius = this.disc.drawLone(this.fb, this.lone, this.radius, globe)
    } else if (this.planet === null) {
      globe(this.radius, true)
    } else {
      this.drawnRadius = this.disc.draw(this.fb, this.planet, this.radius, opts.lightDir, globe)
    }
    if (this.world !== undefined) {
      this.worldLayer ??= new WorldPortraitLayer()
      this.worldLayer.apply(this.fb, this.center, this.center, this.radius, surface, opts, this.world)
    }
    this.drawnWorld = paintOf(this.world)
    this.bloom.process(this.fb, 1)
    this.presenter.present(this.fb, this.bloom)
    this.lastMs = nowMs
    this.lastRotation = rotation
    this.lastDrift = drift
    this.lastSky = sky
    this.lastDisc = disc
    this.lastLiving = this.living.stepNow()
    this.lastColony = this.colonies.stamp
    this.lastLightX = light.x
    this.lastLightY = light.y
    this.dirty = this.ground.pending
  }

  private orbitSeason(gameTime: number): number {
    if (this.planet === null || !(this.planet.period > 0)) {
      return 0
    }
    const phase = gameTime / this.planet.period + this.planet.m0 / TAU
    return phase - Math.floor(phase)
  }
}
