import { Framebuffer } from '../render/framebuffer'
import { drawGlobe, globeLightInto, type GlobeLight } from '../render/globe'
import { C, PALETTE_RGB } from '../render/palette'
import { axialTiltRad } from '../surface'
import type { BuiltWorld } from '../systems/world/classes'
import type { WorldState } from '../systems/world/types'
import { drawCities, drawEvents, drawRoutes } from './worldLabMarks'
import { tintRegions } from './worldLabTint'
import type { WorldView } from './worldLabView'

export type View = 'countries' | 'cities' | 'natural'

const TILT = 0.32
const LIGHT = { x: -0.75, y: -0.15 }

/* Fourteen bold country colours spread round the wheel, so neighbours read apart over a blue sea (the lab's own; the game's dim civ inks are a separate rule). */
const COUNTRY_HEX = ['#e8553f', '#f0a030', '#e6cf48', '#8fd14f', '#3dbd6c', '#35c7b6', '#4aa8f0', '#7a82f5', '#a967ea', '#e05fc0', '#f29a8c', '#c9a36a', '#a6dccf', '#ff7b9c']
export const COUNTRY_RGB: readonly (readonly [number, number, number])[] = COUNTRY_HEX.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] as const)

export function countryCss(colour: number): string {
  const [r, g, b] = COUNTRY_RGB[colour]
  return `rgb(${r}, ${g}, ${b})`
}

export interface Projected {
  x: number
  y: number
  front: boolean
}

export interface FrameInfo {
  hoverCountry: number
  time: number
  view: View
}

/* The lab globe: the game's own drawGlobe for the planet, then the model's countries, fronts, cities and routes over it, all read from real state. */
export class GlobeView {
  readonly fb = new Framebuffer(1, 1)
  rgba = new Uint32Array(1)
  bytes = new Uint8ClampedArray(1)
  cellOf = new Int32Array(1)
  litOf = new Float32Array(1)
  cx = 0
  cy = 0
  R = 1
  rot = 0
  private light: GlobeLight = { x: 0, y: 0, z: 0 }

  resize(w: number, h: number): void {
    this.fb.resize(w, h)
    this.rgba = new Uint32Array(w * h)
    this.bytes = new Uint8ClampedArray(this.rgba.buffer)
    this.cellOf = new Int32Array(w * h)
    this.litOf = new Float32Array(w * h)
  }

  /* Screen position of a map cell's centre, as drawGlobe maps it. */
  project(world: BuiltWorld, cell: number): Projected {
    const { cols, rows } = world.surface
    const col = cell % cols
    const row = Math.floor(cell / cols)
    const lat = Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
    const lon = -Math.PI + ((col + 0.5) * 2 * Math.PI) / cols
    const a = lon - this.rot
    const u = Math.cos(lat) * Math.cos(a)
    const qz = Math.cos(lat) * Math.sin(a)
    const qy = Math.sin(lat)
    const ct = Math.cos(TILT)
    const st = Math.sin(TILT)
    const v = qy * ct + qz * st
    const z = -qy * st + qz * ct
    return { x: this.cx + u * this.R, y: this.cy - v * this.R, front: z > 0.08 }
  }

  pick(x: number, y: number): number {
    const i = Math.floor(y) * this.fb.width + Math.floor(x)
    return i >= 0 && i < this.cellOf.length ? this.cellOf[i] : -1
  }

  /* Cell and light per pixel, with the same mapping as drawGlobe. */
  private mapPixels(world: BuiltWorld): void {
    const { cols, rows } = world.surface
    const W = this.fb.width
    const R = this.R
    const ct = Math.cos(TILT)
    const st = Math.sin(TILT)
    const l = globeLightInto(this.light, LIGHT, TILT, axialTiltRad(world.seed), 0)
    this.cellOf.fill(-1)
    const y0 = Math.max(0, Math.floor(this.cy - R))
    const y1 = Math.min(this.fb.height - 1, Math.ceil(this.cy + R))
    const x0 = Math.max(0, Math.floor(this.cx - R))
    const x1 = Math.min(W - 1, Math.ceil(this.cx + R))
    for (let py = y0; py <= y1; py++) {
      const v = -(py + 0.5 - this.cy) / R
      for (let px = x0; px <= x1; px++) {
        const u = (px + 0.5 - this.cx) / R
        const d2 = u * u + v * v
        if (d2 >= 1) {
          continue
        }
        const z = Math.sqrt(1 - d2)
        const qy = v * ct - z * st
        const qz = v * st + z * ct
        const lat = Math.asin(qy > 1 ? 1 : qy < -1 ? -1 : qy)
        let lon = Math.atan2(qz, u) + this.rot
        lon -= 2 * Math.PI * Math.floor((lon + Math.PI) / (2 * Math.PI))
        const col = Math.min(cols - 1, Math.floor(((lon + Math.PI) * cols) / (2 * Math.PI)))
        const row = Math.min(rows - 1, Math.max(0, Math.floor(((Math.PI / 2 - lat) * rows) / Math.PI)))
        const o = py * W + px
        this.cellOf[o] = row * cols + col
        this.litOf[o] = u * l.x + v * l.y + z * l.z
      }
    }
  }

  render(world: BuiltWorld, view: WorldView, info: FrameInfo, s: WorldState | null): void {
    const fb = this.fb
    fb.clear(C.void)
    for (let k = 0; k < (fb.width * fb.height) / 140; k++) {
      const h = Math.imul(k + 1, 0x9e3779b1) >>> 0
      fb.set(h % fb.width, (h >>> 12) % fb.height, k % 3 === 0 ? C.steel : C.slate)
    }
    drawGlobe(fb, undefined, this.cx, this.cy, this.R, world.surface, { rotation: this.rot, tilt: TILT, lightDir: LIGHT, axialTilt: axialTiltRad(world.seed), season: 0, clouds: info.view === 'natural', gameTime: info.time * 0.4, dayLength: 60 }, world.climate)
    const px = fb.pixels
    for (let i = 0; i < px.length; i++) {
      const p = px[i] * 3
      this.rgba[i] = (255 << 24) | (PALETTE_RGB[p + 2] << 16) | (PALETTE_RGB[p + 1] << 8) | PALETTE_RGB[p]
    }
    this.mapPixels(world)
    if (info.view !== 'natural') {
      tintRegions(this, world, view, info)
    }
    if (info.view === 'cities' && s !== null) {
      drawRoutes(this, world, s, view)
    }
    drawCities(this, world, view, info)
    if (info.view !== 'natural') {
      drawEvents(this, world, view, s, info)
    }
  }

  blend(x: number, y: number, rgb: readonly number[], a: number): void {
    const ix = Math.round(x)
    const iy = Math.round(y)
    if (ix < 0 || iy < 0 || ix >= this.fb.width || iy >= this.fb.height) {
      return
    }
    const b = (iy * this.fb.width + ix) * 4
    const out = this.bytes
    out[b] = out[b] * (1 - a) + rgb[0] * a
    out[b + 1] = out[b + 1] * (1 - a) + rgb[1] * a
    out[b + 2] = out[b + 2] * (1 - a) + rgb[2] * a
  }

  litAt(x: number, y: number): number {
    const i = Math.round(y) * this.fb.width + Math.round(x)
    return i >= 0 && i < this.litOf.length && this.cellOf[i] >= 0 ? this.litOf[i] : 0
  }
}
