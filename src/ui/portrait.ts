import { ART_SCALE } from '../config'
import { Bloom } from '../render/bloom'
import { drawGlobe, lockedRotation, type GlobeOptions } from '../render/globe'
import { Framebuffer } from '../render/framebuffer'
import { C } from '../render/palette'
import { Presenter } from '../render/present'
import { PortraitSurface } from '../render/surfaceSlot'
import { MorphSurface } from '../render/morphSlot'
import { artCanvas } from './cardUnit'
import { MorphNote } from './morphNote'
import { axialTiltRad, planetSeed, type Climate } from '../surface'
import type { PlanetLook } from '../surface/look'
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
export const PORTRAIT_CSS_SIZE = PORTRAIT_ART_SIZE * ART_SCALE
/* The info card's portrait (LB-127): more art pixels at the card's unit, the globe at the same share of the frame. */
export const CARD_PORTRAIT_ART = 72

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

export class PlanetPortrait {
  readonly canvas: HTMLCanvasElement
  private readonly presenter: Presenter
  private readonly bloom = new Bloom(BLOOM_FACTOR)
  private readonly fb: Framebuffer
  private readonly center: number
  private readonly radius: number
  private readonly slot = new MorphSurface()
  readonly note = new MorphNote()
  private readonly globeOptions: GlobeOptions = { rotation: 0, lightDir: { x: 0, y: 0 }, clouds: true }
  private planet: PlanetSpec | null = null
  private tilt = 0
  private dirty = true
  private lastClimate: Climate | null = null
  private lastMs = Number.NEGATIVE_INFINITY
  private lastRotation = Number.NaN
  private lastLightX = Number.NaN
  private lastLightY = Number.NaN
  private gameTime = 0

  /* `card` draws at the card's art size, sized by the card's unit; without it the portrait keeps its 48 art pixels at the scene's scale (the Saved list). */
  constructor(card = false) {
    const art = card ? CARD_PORTRAIT_ART : PORTRAIT_ART_SIZE
    this.fb = new Framebuffer(art, art)
    this.center = art / 2
    this.radius = (PORTRAIT_RADIUS * art) / PORTRAIT_ART_SIZE
    this.canvas = document.createElement('canvas')
    this.canvas.className = 'card-portrait'
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', 'Planet portrait')
    this.presenter = new Presenter(this.canvas)
    if (card) {
      artCanvas(this.canvas, art)
    } else {
      this.presenter.resize(PORTRAIT_CSS_SIZE, PORTRAIT_CSS_SIZE)
    }
  }

  show(planet: PlanetSpec, cls: PlanetClass, starSeed: number, planetIndex: number, tempK: number, look?: PlanetLook): void {
    this.planet = planet
    this.tilt = axialTiltRad(planetSeed(starSeed, planetIndex))
    const before = this.slot.current
    if (this.slot.select(planet, cls, starSeed, planetIndex, tempK, this.orbitSeason(this.gameTime), this.tilt, look) !== before || this.slot.climateMap !== this.lastClimate) {
      this.lastClimate = this.slot.climateMap
      this.dirty = true
    }
    this.note.show(this.slot.morph?.latch ?? null)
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
    const rotation = this.slot.locked ? lockedRotation(light) : portraitRotation(gameTime, this.slot.day)
    const moved = rotation !== this.lastRotation || light.x !== this.lastLightX || light.y !== this.lastLightY
    if (!this.dirty && !moved) {
      return
    }
    if (nowMs - this.lastMs < FRAME_MS) {
      return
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
    drawGlobe(this.fb, this.fb.emissive, this.center, this.center, this.radius, surface, opts, this.slot.climateMap ?? undefined)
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
}
