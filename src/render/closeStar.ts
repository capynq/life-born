import { hash32 } from '../sim/rng'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C, PALETTE_RGB } from './palette'
import type { StarSurfaceLook } from './closeStarLook'

/* A star's close-up surface. A per-radius geometry table (latitude, longitude, mu) is built once; a small equirectangular map of convection cells and spots is built from cells on the sphere itself (so no seam and no band, whatever the cell size) and rebuilt only when the look changes. Each frame turns the map by the rotation phase and shades every disc pixel: linear limb darkening, cells, spots, gravity darkening and an oblate outline for a fast rotator, then a 4-step ramp by temperature with Bayer dither, and emission for the bloom. */

const MAP_W = 384
const MAP_H = 192
const AXIS_TILT = 0.35
const TAU = 2 * Math.PI
const PAL_R = Float32Array.from(PALETTE_RGB, (v) => v / 255)
const JITTER = 1 / 1024
const SPOT_TRIES = 64
const SPOTS_A_BAKE = 4
const LEVEL = 0.82

export function rampFor(tempK: number): readonly number[] {
  if (tempK >= 9000) return [C.starBlue, C.starWhiteBlue, C.ice, C.white]
  if (tempK >= 7000) return [C.starYellow, C.starPale, C.starWhiteBlue, C.white]
  if (tempK >= 5200) return [C.starOrange, C.starYellow, C.starPale, C.white]
  if (tempK >= 4000) return [C.starRed, C.starOrange, C.starYellow, C.starPale]
  return [C.starDeepRed, C.starRed, C.starOrange, C.starYellow]
}

interface Geometry {
  R: number
  oblate: number
  half: number
  lonT: Float32Array
  row: Int32Array
  grav: Float32Array
  mu: Float32Array
}

function buildGeometry(R: number, oblate: number): Geometry {
  const half = Math.ceil(R * (1 + oblate)) + 1
  const side = 2 * half + 1
  const lonT = new Float32Array(side * side)
  const row = new Int32Array(side * side)
  const grav = new Float32Array(side * side)
  const mu = new Float32Array(side * side).fill(-1)
  const ct = Math.cos(AXIS_TILT)
  const st = Math.sin(AXIS_TILT)
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const x = (i - half + 0.5) / R / (1 + oblate)
      const y = (j - half + 0.5) / R
      const r2 = x * x + y * y
      if (r2 >= 1) continue
      const z = Math.sqrt(1 - r2)
      const yb = y * ct + z * st
      const zb = -y * st + z * ct
      const k = j * side + i
      const lat = Math.asin(Math.max(-1, Math.min(1, -yb)))
      lonT[k] = (Math.atan2(x, zb) / TAU + 1) * MAP_W
      row[k] = Math.min(MAP_H - 1, Math.max(0, Math.floor((lat / Math.PI + 0.5) * MAP_H))) * MAP_W
      grav[k] = 1 - 0.6 * oblate * Math.cos(lat) * Math.cos(lat)
      mu[k] = z
    }
  }
  return { R, oblate, half, lonT, row, grav, mu }
}

/* Cells on the sphere: distance to the nearest and second-nearest jittered lattice point of a lattice laid over the unit sphere scaled by k, so a cell is about 1/k of the radius across. */
function cellValue(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  let best = 9
  let second = 9
  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = ix + dx
        const cy = iy + dy
        const cz = iz + dz
        const h = hash32(hash32(hash32(seed, cx), cy), cz)
        const px = cx + (h & 1023) * JITTER - x
        const py = cy + ((h >>> 10) & 1023) * JITTER - y
        const pz = cz + ((h >>> 20) & 1023) * JITTER - z
        const d = px * px + py * py + pz * pz
        if (d < best) {
          second = best
          best = d
        } else if (d < second) {
          second = d
        }
      }
    }
  }
  const f1 = Math.sqrt(best)
  return Math.min(1, Math.sqrt(second) - f1) * 0.6 + (1 - Math.min(1, f1 * 1.4)) * 0.4
}

export class CloseStar {
  private geo: Geometry | null = null
  private readonly map = new Float32Array(MAP_W * MAP_H)
  private readonly spot = new Uint8Array(MAP_W * MAP_H)
  private mapKey = ''
  private baked = 0
  /* The tries at a spot made so far, -1 once they are all painted. */
  private spotted = 0
  private cover = 0
  builds = 0

  /* The spots of tries `from` to `to`; true once their cover is reached or the tries are spent. */
  private paintSpots(look: StarSurfaceLook, from: number, to: number): boolean {
    if (from === 0) {
      this.spot.fill(0)
      this.cover = 0
    }
    for (let k = from; k < to && this.cover < look.spotCover; k++) {
      const h1 = hash32(look.seed, 0x5000 + k) / 4294967296
      const h2 = hash32(look.seed, 0x6000 + k) / 4294967296
      const h3 = hash32(look.seed, 0x7000 + k) / 4294967296
      const band = look.spotCover > 0.05 ? 0.35 + 0.9 * h1 : 0.1 + 0.5 * h1
      const r = 0.04 + 0.12 * h3 * Math.sqrt(look.spotCover / 0.1 + 0.2)
      const sLat = (h2 < 0.5 ? -1 : 1) * band
      const sLon = TAU * ((h2 * 7.31) % 1)
      this.cover += (r * r) / 4
      const y0 = Math.max(0, Math.floor(((sLat - r) / Math.PI + 0.5) * MAP_H))
      const y1 = Math.min(MAP_H - 1, Math.ceil(((sLat + r) / Math.PI + 0.5) * MAP_H))
      for (let y = y0; y <= y1; y++) {
        const lat = ((y + 0.5) / MAP_H - 0.5) * Math.PI
        for (let x = 0; x < MAP_W; x++) {
          const lon = ((x + 0.5) / MAP_W) * TAU
          const c = Math.sin(lat) * Math.sin(sLat) + Math.cos(lat) * Math.cos(sLat) * Math.cos(lon - sLon)
          const d = Math.acos(Math.max(-1, Math.min(1, c)))
          if (d < r) {
            this.spot[y * MAP_W + x] = Math.max(this.spot[y * MAP_W + x], d < 0.45 * r ? 2 : 1)
          }
        }
      }
    }
    return to >= SPOT_TRIES || this.cover >= look.spotCover
  }

  /* Bakes the surface map of a look, at most `rows` of its lines a call and then a few of its spots; true once it is whole. */
  bake(look: StarSurfaceLook, rows = MAP_H): boolean {
    const key = `${look.seed}|${look.spotCover.toFixed(3)}|${look.cellFrac.toFixed(3)}|${look.cellContrast}`
    if (key !== this.mapKey) {
      this.mapKey = key
      this.baked = 0
      this.spotted = 0
      this.builds++
    }
    if (this.spotted < 0) {
      return true
    }
    if (this.baked >= MAP_H) {
      const to = this.spotted + SPOTS_A_BAKE
      this.spotted = this.paintSpots(look, this.spotted, to) ? -1 : to
      return this.spotted < 0
    }
    const k = 1 / look.cellFrac
    const seed = look.seed
    const to = Math.min(MAP_H, this.baked + rows)
    for (let y = this.baked; y < to; y++) {
      const lat = ((y + 0.5) / MAP_H - 0.5) * Math.PI
      const cl = Math.cos(lat) * k
      const sl = Math.sin(lat) * k
      for (let x = 0; x < MAP_W; x++) {
        const lon = ((x + 0.5) / MAP_W) * TAU
        this.map[y * MAP_W + x] = look.cellContrast * (cellValue(cl * Math.cos(lon), sl, cl * Math.sin(lon), seed) - 0.5)
      }
    }
    this.baked = to
    return false
  }

  prepare(look: StarSurfaceLook): void {
    while (!this.bake(look)) {
      continue
    }
  }

  draw(fb: Framebuffer, cx: number, cy: number, radius: number, look: StarSurfaceLook, phase: number, glow = 0.5): void {
    const R = Math.max(1, Math.round(radius))
    if (this.geo === null || this.geo.R !== R || this.geo.oblate !== look.oblate) {
      this.geo = buildGeometry(R, look.oblate)
    }
    this.prepare(look)
    const { half, lonT, row, grav, mu } = this.geo
    const side = 2 * half + 1
    const ramp = rampFor(look.tempK)
    const last = ramp.length - 1
    const ox = Math.round(cx) - half
    const oy = Math.round(cy) - half
    const shift = (((phase / TAU) * MAP_W) % MAP_W) + MAP_W
    const map = this.map
    const spots = this.spot
    const u = look.limbU
    const gain = LEVEL * (look.level ?? 1)
    const W = fb.width
    const pixels = fb.pixels
    const em = fb.emissive
    for (let j = 0; j < side; j++) {
      const py = oy + j
      if (py < 0 || py >= fb.height) continue
      for (let i = 0; i < side; i++) {
        const k = j * side + i
        const m = mu[k]
        if (m < 0) continue
        const px = ox + i
        if (px < 0 || px >= W) continue
        let mx = (lonT[k] + shift) | 0
        mx %= MAP_W
        const at = row[k] + mx
        const spot = spots[at]
        const limb = 1 - u * (1 - m)
        const level = limb * grav[k] * gain * (1 + map[at]) * (spot === 0 ? 1 : 0.4)
        const o = py * W + px
        const s = Math.min(1, Math.max(0, level)) * last
        const idx = Math.floor(s)
        const surface = idx >= last ? ramp[last] : s - idx > bayer(px, py) ? ramp[idx + 1] : ramp[idx]
        if (spot === 2) {
          pixels[o] = m > 0.35 ? C.maroon : surface
        } else if (spot === 1) {
          pixels[o] = m > 0.35 ? C.rust : surface
        } else {
          pixels[o] = surface
        }
        const e = glow * level * level * 0.35
        const c = pixels[o] * 3
        em[o * 3] += e * PAL_R[c]
        em[o * 3 + 1] += e * PAL_R[c + 1]
        em[o * 3 + 2] += e * PAL_R[c + 2]
      }
    }
  }
}
