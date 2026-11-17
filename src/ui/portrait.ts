import { ART_SCALE } from '../config'
import { Bloom } from '../render/bloom'
import { drawGlobe, type GlobeOptions } from '../render/globe'
import { Framebuffer } from '../render/framebuffer'
import { C } from '../render/palette'
import { Presenter } from '../render/present'
import { axialTiltRad, dayLength, generateClimate, generateSurface, planetSeed, seasonBucket, type Climate, type Surface } from '../surface'
import type { PlanetClass, PlanetSpec } from '../systems/types'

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
export const PORTRAIT_CSS_SIZE = PORTRAIT_ART_SIZE * ART_SCALE

const PORTRAIT_CENTER = PORTRAIT_ART_SIZE / 2
const PORTRAIT_FPS = 30
const FRAME_MS = 1000 / PORTRAIT_FPS
const BLOOM_FACTOR = 4
const TAU = 2 * Math.PI
const DEFAULT_LIGHT: Readonly<Vec2> = { x: -1, y: 0 }
const CLIMATE_BUCKET_K = 5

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

export class PortraitSurface {
  private surface: Surface | null = null
  private planet: PlanetSpec | null = null
  private seed = 0
  private cls: PlanetClass | null = null
  private wet = false
  private period = 1
  private bucket = Number.NaN
  private phase = -1
  private season = 0
  private tilt = 0
  private climate: Climate | null = null

  get current(): Surface | null {
    return this.surface
  }

  get day(): number {
    return this.period
  }

  get climateMap(): Climate | null {
    return this.climate
  }

  select(
    planet: PlanetSpec,
    cls: PlanetClass,
    starSeed: number,
    planetIndex: number,
    tempK: number,
    season = 0,
    axialTilt?: number,
  ): Surface {
    const seed = planetSeed(starSeed, planetIndex)
    const bucket = Math.round(tempK / CLIMATE_BUCKET_K)
    const tilt = axialTilt ?? axialTiltRad(seed)
    if (this.surface !== null && seed === this.seed && cls === this.cls && planet.wet === this.wet) {
      if (bucket !== this.bucket || tilt !== this.tilt || seasonBucket(season) !== this.phase) {
        this.bucket = bucket
        this.tilt = tilt
        this.season = season
        this.planet = planet
        this.refreshClimate()
      }
      return this.surface
    }
    this.surface = generateSurface(planet, cls, seed)
    this.planet = planet
    this.seed = seed
    this.cls = cls
    this.wet = planet.wet
    this.period = dayLength(planet, seed)
    this.bucket = bucket
    this.tilt = tilt
    this.season = season
    this.refreshClimate()
    return this.surface
  }

  setSeason(season: number): boolean {
    if (this.surface === null || this.planet === null || seasonBucket(season) === this.phase) {
      return false
    }
    this.season = season
    this.refreshClimate()
    return true
  }

  private refreshClimate(): void {
    if (this.surface === null || this.planet === null) {
      return
    }
    this.phase = seasonBucket(this.season)
    this.climate = generateClimate(this.surface, this.planet, this.bucket * CLIMATE_BUCKET_K, this.season, this.tilt)
  }
}

export class PlanetPortrait {
  readonly canvas: HTMLCanvasElement
  private readonly presenter: Presenter
  private readonly bloom = new Bloom(BLOOM_FACTOR)
  private readonly fb = new Framebuffer(PORTRAIT_ART_SIZE, PORTRAIT_ART_SIZE)
  private readonly slot = new PortraitSurface()
  private readonly globeOptions: GlobeOptions = { rotation: 0, lightDir: { x: 0, y: 0 }, clouds: true }
  private planet: PlanetSpec | null = null
  private tilt = 0
  private dpr = 0
  private dirty = true
  private lastClimate: Climate | null = null
  private lastMs = Number.NEGATIVE_INFINITY
  private lastRotation = Number.NaN
  private lastLightX = Number.NaN
  private lastLightY = Number.NaN
  private gameTime = 0

  constructor() {
    this.canvas = document.createElement('canvas')
    this.canvas.className = 'card-portrait'
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', 'Planet portrait')
    this.presenter = new Presenter(this.canvas)
    this.fit()
  }

  show(planet: PlanetSpec, cls: PlanetClass, starSeed: number, planetIndex: number, tempK: number): void {
    this.planet = planet
    this.tilt = axialTiltRad(planetSeed(starSeed, planetIndex))
    const before = this.slot.current
    if (this.slot.select(planet, cls, starSeed, planetIndex, tempK, this.orbitSeason(this.gameTime), this.tilt) !== before || this.slot.climateMap !== this.lastClimate) {
      this.lastClimate = this.slot.climateMap
      this.dirty = true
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
    const rotation = portraitRotation(gameTime, this.slot.day)
    const moved = rotation !== this.lastRotation || light.x !== this.lastLightX || light.y !== this.lastLightY
    if (!this.dirty && !moved) {
      return
    }
    if (nowMs - this.lastMs < FRAME_MS) {
      return
    }
    if (window.devicePixelRatio !== this.dpr) {
      this.fit()
    }
    const opts = this.globeOptions
    opts.rotation = rotation
    opts.lightDir.x = light.x
    opts.lightDir.y = light.y
    opts.gameTime = gameTime
    opts.dayLength = this.slot.day
    opts.axialTilt = this.tilt
    opts.season = this.orbitSeason(gameTime)
    this.fb.clear(C.void)
    drawGlobe(this.fb, this.fb.emissive, PORTRAIT_CENTER, PORTRAIT_CENTER, PORTRAIT_RADIUS, surface, opts, this.slot.climateMap ?? undefined)
    this.bloom.process(this.fb, 1)
    this.presenter.present(this.fb, this.bloom)
    this.lastMs = nowMs
    this.lastRotation = rotation
    this.lastLightX = light.x
    this.lastLightY = light.y
    this.dirty = false
  }

  private orbitSeason(gameTime: number): number {
    if (this.planet === null || !(this.planet.period > 0)) {
      return 0
    }
    const phase = gameTime / this.planet.period + this.planet.m0 / TAU
    return phase - Math.floor(phase)
  }

  private fit(): void {
    this.dpr = window.devicePixelRatio || 1
    this.presenter.resize(PORTRAIT_CSS_SIZE, PORTRAIT_CSS_SIZE, this.dpr)
    this.dirty = true
  }
}
