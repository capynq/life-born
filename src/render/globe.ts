import type { Climate, Surface } from '../surface/types'
import { CELL_NIGHT, CELL_RAMP_FLAT } from '../surface/biomes'
import { TERRAIN, TERRAIN_NIGHT, TERRAIN_RAMP_FLAT } from '../surface/terrain'
import { cloudCover } from '../surface/weather'
import { RING_BACK, RING_FRONT, RING_TABLE_SIZE, ringTable, type RingSpec } from '../surface/rings'
import { C, PALETTE_RGB } from './palette'
import { ORBIT_BACK, ORBIT_FRONT } from '../surface/overlay'
import { bayer } from './dither'
import { stationPass } from './closeGlobeOrbit'
import type { Framebuffer } from './framebuffer'
import { isCloudWorld } from '../surface/morphPlan'
import type { GroundView } from './relief/groundView'
import { drawSmallSolid } from './relief/smallGlobe'
import {
  CLOUD_DAY_RAMP,
  CLOUD_NIGHT,
  DEFAULT_DAY_LENGTH,
  DEFAULT_TILT,
  DITHER_BAND,
  FRESH_GLOW,
  GIANT_CLASSES,
  GIANT_SHEAR,
  globeLightInto,
  HEAT_DAY_GLOW,
  HEAT_NIGHT_GLOW,
  LAVA_GLOW_INDEX,
  RIM_DAY,
  RIM_DAY_PALE,
  RIM_NIGHT,
  RIM_NIGHT_PALE,
  RING_BANDS_PER_RADIUS,
  RING_DARK,
  RING_RAMP,
  SHADE_STEPS,
  TAU,
  TWILIGHT_BAND,
  type GlobeLight,
} from './globeLight'

export interface GlobeOptions {
  rotation: number
  tilt?: number
  lightDir: { x: number; y: number }
  axialTilt?: number
  season?: number
  clouds?: boolean
  gameTime?: number
  dayLength?: number
  rings?: boolean
  /* A solid world's ground that sharpens over the next draws, for a picture drawn again and again; without it the whole ground is made at once. */
  ground?: GroundView
}

export * from './globeLight'

const LIGHT_SCRATCH: GlobeLight = { x: 0, y: 0, z: 0 }

/* A globe drawn by itself on the framebuffer: a solid world by its ground (relief/smallGlobe.ts), a cloud world here, with the rings and stations of either. */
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
  const light = globeLightInto(LIGHT_SCRATCH, opts.lightDir, tilt, opts.axialTilt ?? 0, opts.season)
  const lx = light.x
  const ly = light.y
  const ring = opts.rings === false ? null : surface.rings ?? null
  if (ring !== null) {
    drawRing(fb, cx, cy, R, ring, RING_BACK, lx, ly)
  }
  const stations = climate?.orbits
  if (stations !== undefined) {
    stationPass(fb, stations, cx, cy, R, opts.gameTime ?? 0, ORBIT_BACK)
  }
  if (isCloudWorld(surface)) {
    opts.ground?.rest()
    drawCloudWorld(fb, emissive, cx, cy, R, surface, opts, climate, light)
  } else {
    drawSmallSolid(fb, emissive, cx, cy, R, surface, opts, climate)
  }
  if (ring !== null) {
    drawRing(fb, cx, cy, R, ring, RING_FRONT, lx, ly)
  }
  if (stations !== undefined) {
    stationPass(fb, stations, cx, cy, R, opts.gameTime ?? 0, ORBIT_FRONT)
  }
}

/* The deck of a giant or a greenhouse in its four flat steps. */
function drawCloudWorld(fb: Framebuffer, emissive: Float32Array | undefined, cx: number, cy: number, R: number, surface: Surface, opts: GlobeOptions, climate: Climate | undefined, light: GlobeLight): void {
  const tilt = opts.tilt ?? DEFAULT_TILT
  const ct = Math.cos(tilt)
  const st = Math.sin(tilt)
  const rot = opts.rotation
  const { x: lx, y: ly, z: lz } = light
  const dayLength = opts.dayLength ?? DEFAULT_DAY_LENGTH
  const cloudGrid =
    climate !== undefined && (opts.clouds ?? true)
      ? cloudCover(surface, climate, opts.gameTime ?? 0, dayLength)
      : undefined
  const splash = surface.splash
  const glow = surface.glow
  const terrainNow = surface.terrain

  const invR = 1 / R
  const R2 = R * R
  const Rr = (R + 1) * (R + 1)
  const shearRate =
    GIANT_CLASSES.has(surface.cls) && opts.gameTime !== undefined ? (TAU / dayLength) * GIANT_SHEAR * opts.gameTime : 0
  const W = fb.width
  const x0 = Math.max(0, Math.floor(cx - R - 1))
  const x1 = Math.min(W - 1, Math.ceil(cx + R + 1))
  const y0 = Math.max(0, Math.floor(cy - R - 1))
  const y1 = Math.min(fb.height - 1, Math.ceil(cy + R + 1))
  const pixels = fb.pixels
  const cols = surface.cols
  const rows = surface.rows
  const ramp = climate === undefined ? TERRAIN_RAMP_FLAT : climate.ramp ?? CELL_RAMP_FLAT
  const night = climate === undefined ? TERRAIN_NIGHT : climate.night ?? CELL_NIGHT
  const heat = climate?.heat ?? 0
  const cellCodes = climate === undefined ? surface.terrain : climate.shade
  const atmosphere = surface.atmosphere
  const rimDay = climate?.paleSky === true ? RIM_DAY_PALE : RIM_DAY
  const rimNight = climate?.paleSky === true ? RIM_NIGHT_PALE : RIM_NIGHT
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
          pixels[rowBase + px] = u * lx + v * ly > 0 ? rimDay : rimNight
        }
        continue
      }
      const z = Math.sqrt(1 - d2 * invR * invR)
      const lit = u * lx + v * ly + z * lz
      const qy = v * ct - z * st
      const qz = v * st + z * ct
      const lat = Math.asin(qy > 1 ? 1 : qy < -1 ? -1 : qy)
      let lon = Math.atan2(qz, u) + rot + (shearRate === 0 ? 0 : shearRate * Math.cos(2 * lat))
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
      if (climate !== undefined && terrainNow[cell] === TERRAIN.scar) {
        code = TERRAIN.scar
      }
      const o = rowBase + px
      if (cloudGrid !== undefined && cloudGrid[cell] > bayer(px, py)) {
        pixels[o] = lit <= 0 ? CLOUD_NIGHT : CLOUD_DAY_RAMP[Math.min(3, Math.floor(lit * SHADE_STEPS))]
        continue
      }
      if (lit <= 0) {
        if (lit > -TWILIGHT_BAND && bayer(px, py) < 1 + lit / TWILIGHT_BAND) {
          pixels[o] = ramp[code * SHADE_STEPS]
        } else {
          pixels[o] = night[code]
        }
        if (heat > 0 && emissive !== undefined) {
          addGlow(emissive, o, heat * HEAT_NIGHT_GLOW)
        }
        if (glow !== undefined && glow[cell] > 0 && emissive !== undefined) {
          addGlow(emissive, o, glow[cell] * FRESH_GLOW)
        }
        continue
      }
      if (splash !== undefined && splash[cell] > bayer(px, py)) {
        pixels[o] = C.white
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
      if (heat > 0 && emissive !== undefined) {
        addGlow(emissive, o, heat * HEAT_DAY_GLOW)
      }
      if (glow !== undefined && glow[cell] > 0 && emissive !== undefined) {
        addGlow(emissive, o, glow[cell] * FRESH_GLOW)
      }
    }
  }
}

function drawRing(
  fb: Framebuffer,
  cx: number,
  cy: number,
  R: number,
  ring: RingSpec,
  want: number,
  lx: number,
  ly: number,
): void {
  const reach = ring.outer * R
  const cosT = Math.cos(ring.tilt)
  const sinT = Math.sin(ring.tilt)
  const table = ringTable(ring)
  const span = ring.outer - ring.inner
  const tableScale = (RING_TABLE_SIZE - 1) / span
  const W = fb.width
  const x0 = Math.max(0, Math.floor(cx - reach))
  const x1 = Math.min(W - 1, Math.ceil(cx + reach))
  const y0 = Math.max(0, Math.floor(cy - reach * cosT))
  const y1 = Math.min(fb.height - 1, Math.ceil(cy + reach * cosT))
  const pixels = fb.pixels
  for (let py = y0; py <= y1; py++) {
    const v = -(py + 0.5 - cy) / R
    for (let px = x0; px <= x1; px++) {
      const u = (px + 0.5 - cx) / R
      const b = v / cosT
      const rho = Math.sqrt(u * u + b * b)
      if (rho < ring.inner || rho > ring.outer) {
        continue
      }
      const depth = b * sinT
      const hit = depth >= 0 ? RING_FRONT : RING_BACK
      if (hit !== want) {
        continue
      }
      const screen2 = u * u + v * v
      if (hit === RING_FRONT && screen2 < 1 && depth <= Math.sqrt(1 - screen2)) {
        continue
      }
      const opacity = table[Math.round((rho - ring.inner) * tableScale)]
      if (opacity <= bayer(px, py)) {
        continue
      }
      pixels[py * W + px] = u * lx + v * ly > 0 ? RING_RAMP[Math.floor(rho * RING_BANDS_PER_RADIUS) & 3] : RING_DARK
    }
  }
}

export function addGlow(emissive: Float32Array, pixel: number, strength: number): void {
  const o = pixel * 3
  const p = LAVA_GLOW_INDEX * 3
  emissive[o] += (PALETTE_RGB[p] / 255) * strength
  emissive[o + 1] += (PALETTE_RGB[p + 1] / 255) * strength
  emissive[o + 2] += (PALETTE_RGB[p + 2] / 255) * strength
}
