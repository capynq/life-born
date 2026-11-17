import { Flag, Kind } from '../sim/bodies'
import { Starfield } from './background'
import { Bloom } from './bloom'
import type { Camera } from './camera'
import { DarkMatterLayer, DustLayer } from './dust'
import { Effects } from './effects'
import { Framebuffer } from './framebuffer'
import { ACCRETION } from '../config'
import { C } from './palette'
import { circle, ditherCircle, emitDisc, fillCircle, ring } from './raster'
import { drawGiant, drawPulsar, drawStar, drawWhiteDwarf } from './stars'
import type { BodyView } from './view'

export interface BodyMarker {
  x: number
  y: number
  r: number
}

export interface SceneState {
  epoch: 'singularity' | 'inflation' | 'cosmos'
  time: number
  realTime: number
  showDarkMatter: boolean
  selected?: BodyMarker
  hover?: BodyMarker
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
const BRACKET_LENGTH = 3
const BRACKET_MIN_REACH = 4
const BRACKET_PAD = 3
const BRACKET_PULSE_RATE = 3
const HOVER_MIN_REACH = 3
const HOVER_PAD = 2
const HOVER_DENSITY = 0.5
export const BLACK_HOLE_CAP_PX = 5

export function blackHoleRadiusPx(radiusPx: number): number {
  return Math.min(Math.max(1, radiusPx), BLACK_HOLE_CAP_PX)
}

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
    if (state.hover) {
      this.drawHover(state.hover, camera)
    }
    if (state.selected) {
      this.drawSelected(state.selected, camera, state.realTime)
    }
    this.bloom.process(fb, 1)
  }

  private drawSelected(marker: BodyMarker, camera: Camera, realTime: number): void {
    const { fb } = this
    const cx = camera.worldToScreenX(marker.x)
    const cy = camera.worldToScreenY(marker.y)
    const pulse = Math.round(Math.sin(realTime * BRACKET_PULSE_RATE))
    const reach = Math.max(BRACKET_MIN_REACH, marker.r * camera.zoom + BRACKET_PAD) + pulse
    for (let sy = -1; sy <= 1; sy += 2) {
      for (let sx = -1; sx <= 1; sx += 2) {
        const cornerX = Math.round(cx + sx * reach)
        const cornerY = Math.round(cy + sy * reach)
        for (let k = 0; k < BRACKET_LENGTH; k++) {
          fb.set(cornerX - sx * k, cornerY, C.ice)
          fb.set(cornerX, cornerY - sy * k, C.ice)
        }
      }
    }
  }

  private drawHover(marker: BodyMarker, camera: Camera): void {
    const radius = Math.max(HOVER_MIN_REACH, marker.r * camera.zoom + HOVER_PAD)
    ring(
      this.fb,
      camera.worldToScreenX(marker.x),
      camera.worldToScreenY(marker.y),
      radius - RING_HALF_THICKNESS,
      radius + RING_HALF_THICKNESS,
      C.steel,
      HOVER_DENSITY,
    )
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
          if (view.flags && view.flags[i] & Flag.Giant) {
            drawGiant(fb, sx, sy, size, view.life ? view.life[i] : 0, realTime)
          } else {
            drawStar(fb, sx, sy, size, view.mass ? view.mass[i] : ACCRETION.starMass, realTime)
          }
          break
        case Kind.WhiteDwarf:
          drawWhiteDwarf(fb, sx, sy)
          break
        case Kind.NeutronStar:
          drawPulsar(fb, sx, sy, view.id ? view.id[i] : i, realTime)
          break
        case Kind.Planet:
          fillCircle(fb, sx, sy, size, C.ocean)
          break
        case Kind.BlackHole: {
          const holeRadius = blackHoleRadiusPx(size)
          fillCircle(fb, sx, sy, holeRadius, C.void)
          circle(fb, sx, sy, holeRadius + 1, C.orchid)
          break
        }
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
