import type { Climate, Surface } from '../surface/types'
import { CELL_NIGHT, CELL_RAMP_FLAT, RIVER_SHADE } from '../surface/biomes'
import { TERRAIN, TERRAIN_NIGHT, TERRAIN_RAMP_FLAT } from '../surface/terrain'
import { C, PALETTE_RGB } from './palette'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'

export interface GlobeOptions {
  rotation: number
  tilt?: number
  lightDir: { x: number; y: number }
}

const DEFAULT_TILT = 0.41
const LIGHT_Z = 0.55
const SHADE_STEPS = 4
const DITHER_BAND = 0.15
const LAVA_DAY_GLOW = 0.18
const LAVA_NIGHT_GLOW = 0.7
const LAVA_GLOW_INDEX = C.lavaBright
const RIM_DAY = C.cyan
const RIM_NIGHT = C.indigo
const TAU = 2 * Math.PI

export const NIGHT_CITY_GLOW = 0

export function drawGlobe(
  fb: Framebuffer,
  emissive: Float32Array | undefined,
  cx: number,
  cy: number,
  radiusPx: number,
  surface: Surface,
  opts: GlobeOptions,
  climate?: Climate,
): void {
  const R = radiusPx
  if (!(R >= 1)) {
    return
  }
  const tilt = opts.tilt ?? DEFAULT_TILT
  const ct = Math.cos(tilt)
  const st = Math.sin(tilt)
  const rot = opts.rotation
  let lx = opts.lightDir.x
  let ly = -opts.lightDir.y
  const lz0 = LIGHT_Z
  const ll = Math.hypot(lx, ly, lz0)
  lx /= ll
  ly /= ll
  const lz = lz0 / ll

  const invR = 1 / R
  const R2 = R * R
  const Rr = (R + 1) * (R + 1)
  const W = fb.width
  const x0 = Math.max(0, Math.floor(cx - R - 1))
  const x1 = Math.min(W - 1, Math.ceil(cx + R + 1))
  const y0 = Math.max(0, Math.floor(cy - R - 1))
  const y1 = Math.min(fb.height - 1, Math.ceil(cy + R + 1))
  const pixels = fb.pixels
  const cols = surface.cols
  const rows = surface.rows
  const ramp = climate === undefined ? TERRAIN_RAMP_FLAT : CELL_RAMP_FLAT
  const night = climate === undefined ? TERRAIN_NIGHT : CELL_NIGHT
  const cellCodes = climate === undefined ? surface.terrain : climate.shade
  const riverCells = climate?.river
  const riverFloor = R >= 80 ? 1 : R >= 40 ? 2 : 4
  const atmosphere = surface.atmosphere
  const colScale = cols / TAU
  const rowScale = rows / Math.PI
  const lonOffset = Math.PI
  const halfPi = Math.PI / 2

  for (let py = y0; py <= y1; py++) {
    const dy = py + 0.5 - cy
    const v = -dy * invR
    const rowBase = py * W
    for (let px = x0; px <= x1; px++) {
      const dx = px + 0.5 - cx
      const d2 = dx * dx + dy * dy
      if (d2 >= Rr) {
        continue
      }
      const u = dx * invR
      if (d2 >= R2) {
        if (atmosphere) {
          pixels[rowBase + px] = u * lx + v * ly > 0 ? RIM_DAY : RIM_NIGHT
        }
        continue
      }
      const z = Math.sqrt(1 - d2 * invR * invR)
      const lit = u * lx + v * ly + z * lz
      const qy = v * ct - z * st
      const qz = v * st + z * ct
      const lat = Math.asin(qy > 1 ? 1 : qy < -1 ? -1 : qy)
      let lon = Math.atan2(qz, u) + rot
      lon -= TAU * Math.floor((lon + Math.PI) / TAU)
      let col = Math.floor((lon + lonOffset) * colScale)
      if (col >= cols) {
        col = cols - 1
      }
      let row = Math.floor((halfPi - lat) * rowScale)
      if (row < 0) {
        row = 0
      } else if (row >= rows) {
        row = rows - 1
      }
      const cell = row * cols + col
      let code = cellCodes[cell]
      if (riverCells !== undefined && riverCells[cell] >= riverFloor) {
        code = RIVER_SHADE
      }
      const o = rowBase + px
      if (lit <= 0) {
        pixels[o] = night[code]
        if (code === TERRAIN.lava && emissive !== undefined) {
          addGlow(emissive, o, LAVA_NIGHT_GLOW)
        }
        continue
      }
      const s = lit * SHADE_STEPS
      let k = Math.floor(s)
      if (k >= SHADE_STEPS) {
        k = SHADE_STEPS - 1
      }
      const f = s - Math.floor(s)
      if (k < SHADE_STEPS - 1 && f > 1 - DITHER_BAND && bayer(px, py) < (f - (1 - DITHER_BAND)) / DITHER_BAND) {
        k++
      }
      pixels[o] = ramp[code * SHADE_STEPS + k]
      if (code === TERRAIN.lava && emissive !== undefined) {
        addGlow(emissive, o, LAVA_DAY_GLOW)
      }
    }
  }
}

function addGlow(emissive: Float32Array, pixel: number, strength: number): void {
  const o = pixel * 3
  const p = LAVA_GLOW_INDEX * 3
  emissive[o] += (PALETTE_RGB[p] / 255) * strength
  emissive[o + 1] += (PALETTE_RGB[p + 1] / 255) * strength
  emissive[o + 2] += (PALETTE_RGB[p + 2] / 255) * strength
}
