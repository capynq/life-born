import { Kind } from '../sim/bodies'
import { Starfield } from './background'
import { Bloom } from './bloom'
import type { Camera } from './camera'
import { DarkMatterLayer, DustLayer } from './dust'
import { Effects } from './effects'
import { Framebuffer } from './framebuffer'
import { ACCRETION } from '../config'
import { C } from './palette'
import { circle, ditherCircle, emitDisc, fillCircle, ring } from './raster'
import { drawStar } from './stars'
import type { BodyView } from './view'

export interface SceneState {
  epoch: 'singularity' | 'inflation' | 'cosmos'
  time: number
  realTime: number
  showDarkMatter: boolean
}

const BLOOM_FACTOR = 4
const SINGULARITY_DISC_RADIUS = 18
const SINGULARITY_CORE_RADIUS = 2
const SINGULARITY_DITHER_RADIUS = 4
const SINGULARITY_SPARKLE_BASE = 6
const RING_PERIOD = 3
const RING_MIN_RADIUS = 4
const RING_MAX_RADIUS = 16
const RING_HALF_THICKNESS = 0.5
const RING_PEAK_DENSITY = 0.8
const SPARKLE_COUNT = 4

export class SceneRenderer {
  readonly fb: Framebuffer
  readonly bloom: Bloom
  readonly effects: Effects
  private readonly starfield: Starfield
  private readonly dust: DustLayer
  private readonly darkMatter: DarkMatterLayer

  constructor(width: number, height: number, seed: number) {
    this.fb = new Framebuffer(width, height)
    this.bloom = new Bloom(BLOOM_FACTOR)
    this.effects = new Effects()
    this.starfield = new Starfield(seed)
    this.dust = new DustLayer()
    this.darkMatter = new DarkMatterLayer()
  }

  resize(width: number, height: number): void {
    this.fb.resize(width, height)
  }

  draw(view: BodyView, camera: Camera, state: SceneState): void {
    const { fb } = this
    fb.clear(C.void)
    this.starfield.draw(fb, camera, state.realTime)
    if (state.epoch === 'singularity') {
      this.drawSingularity(camera, state.realTime)
    }
    if (state.showDarkMatter) {
      this.darkMatter.draw(fb, view, camera)
    }
    this.dust.draw(fb, view, camera)
    this.drawBodies(view, camera, state.realTime)
    this.effects.update(state.realTime)
    this.effects.draw(fb, camera, state.realTime)
    this.bloom.process(fb, 1)
  }

  private drawBodies(view: BodyView, camera: Camera, realTime: number): void {
    const { fb } = this
    for (let i = 0; i < view.count; i++) {
      const kind = view.kind[i]
      if (kind === Kind.Dust || kind === Kind.DarkMatter || kind === Kind.Probe) {
        continue
      }
      const sx = camera.worldToScreenX(view.x[i])
      const sy = camera.worldToScreenY(view.y[i])
      const size = Math.max(1, view.radius[i] * camera.zoom)
      switch (kind) {
        case Kind.Star:
          drawStar(fb, sx, sy, size, view.mass ? view.mass[i] : ACCRETION.starMass, realTime)
          break
        case Kind.Planet:
          fillCircle(fb, sx, sy, size, C.ocean)
          break
        case Kind.BlackHole:
          fillCircle(fb, sx, sy, size, C.void)
          circle(fb, sx, sy, size + 1, C.orchid)
          break
        case Kind.Comet:
          fillCircle(fb, sx, sy, size, C.ice)
          break
      }
    }
  }

  private drawSingularity(camera: Camera, t: number): void {
    const { fb } = this
    const cx = camera.worldToScreenX(0)
    const cy = camera.worldToScreenY(0)

    ditherCircle(fb, cx, cy, SINGULARITY_DITHER_RADIUS, C.void, C.starWhiteBlue, 0.45)
    emitDisc(fb, cx, cy, SINGULARITY_DISC_RADIUS, C.starWhiteBlue, 1.4 + 0.5 * Math.sin(t * 2.1))
    fillCircle(fb, cx, cy, SINGULARITY_CORE_RADIUS, C.white)

    const orbit = SINGULARITY_SPARKLE_BASE + Math.sin(t * 1.3)
    for (let k = 0; k < SPARKLE_COUNT; k++) {
      const angle = t * 0.7 + (k * Math.PI) / 2
      fb.set(Math.round(cx + Math.cos(angle) * orbit), Math.round(cy + Math.sin(angle) * orbit), C.ice)
    }

    const phase = (t % RING_PERIOD) / RING_PERIOD
    const radius = RING_MIN_RADIUS + (RING_MAX_RADIUS - RING_MIN_RADIUS) * phase
    const density = RING_PEAK_DENSITY * (1 - phase)
    ring(fb, cx, cy, radius - RING_HALF_THICKNESS, radius + RING_HALF_THICKNESS, C.cyan, density)
  }
}
