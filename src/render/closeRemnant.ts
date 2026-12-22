import type { CloudLayer } from './cloudLayer'
import { CLOUD_FACTOR } from './cloudLayer'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { emitDisc } from './raster'
import type { StarSurfaceLook } from './closeStarLook'

/* White dwarf and neutron-star close-ups. A white dwarf is framed like a planet: a smooth sphere with limb darkening and a faint mottling that turns with its spin, hot blue-white when young and cooling toward yellow and orange with age. A neutron star is a few pixels across: a pulsar is a hot blue-white sphere with two opposite tapered cones of light sweeping around it at the display rate, soft on the haze layer and dithered where there is none, and only while the sim says it is a pulsar; any other neutron star is a small cool grey-blue sphere with a faint limb and no beams. */

export const WD_RADIUS_PX = 80
export const WD_BASE_PX = 1
export const WD_START_K = 18000
export const WD_COOL_S = 150
export const WD_COOL_POWER = 0.75
export const WD_FLOOR_K = 4200
export const NS_RADIUS_PX = 5
export const PULSAR_FLOOR_S = 0.5
export const BEAM_REACH_FRACTION = 0.34
const BEAM_FADE_FROM = 0.2
const BEAM_HALF_ANGLE = 0.07
const BEAM_SOFT = 1.3
const FLASH_POWER = 14
const HOT_SPHERE = [C.starBlue, C.starWhiteBlue, C.ice, C.white] as const
const COLD_SPHERE = [C.abyss, C.deep, C.slate, C.steel] as const
const SPHERE_LEVEL = 0.9
const SPHERE_LIMB = 0.55

export function whiteDwarfTempK(age: number): number {
  return Math.max(WD_FLOOR_K, WD_START_K * Math.pow(1 + Math.max(0, age) / WD_COOL_S, -WD_COOL_POWER))
}

/* The surface a white dwarf shows: no spots, wide faint mottling turning with the spin, mild limb darkening. */
export function whiteDwarfLook(id: number, age: number): StarSurfaceLook {
  return { tempK: whiteDwarfTempK(age), spotCover: 0, cellFrac: 0.28, cellContrast: 0.3, limbU: 0.6, oblate: 0, seed: id, level: 0.64 }
}

export function pulsarDisplayPeriodS(trueSeconds: number): number {
  return Math.max(PULSAR_FLOOR_S, trueSeconds)
}

export interface NeutronLook {
  pulsar: boolean
  angle: number
  reach: number
  strength: number
}

function drawSphere(fb: Framebuffer, cx: number, cy: number, radius: number, ramp: readonly number[], level: number): void {
  const R = Math.max(1.5, radius)
  const last = ramp.length - 1
  const ix = Math.round(cx)
  const iy = Math.round(cy)
  const reach = Math.ceil(R) + 1
  for (let y = iy - reach; y <= iy + reach; y++) {
    for (let x = ix - reach; x <= ix + reach; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const d2 = dx * dx + dy * dy
      if (d2 > R * R || x < 0 || y < 0 || x >= fb.width || y >= fb.height) {
        continue
      }
      const mu = Math.sqrt(1 - d2 / (R * R))
      const s = Math.min(1, level * (1 - SPHERE_LIMB * (1 - mu))) * last
      const i = Math.floor(s)
      fb.pixels[y * fb.width + x] = i >= last ? ramp[last] : s - i > bayer(x, y) ? ramp[i + 1] : ramp[i]
    }
  }
}

function conePoint(fb: Framebuffer, cx: number, cy: number, ux: number, uy: number, t: number, k: number, lit: number, colour: number): void {
  const px = Math.round(cx + ux * t - uy * k)
  const py = Math.round(cy + uy * t + ux * k)
  if (lit > bayer(px, py)) {
    fb.set(px, py, colour)
  }
}

/* A tapered cone of light from the star outward: widest and faintest at the far end. On the haze layer it is a chain of soft blobs; the dithered pixels over it only carry the bright root, where the cone is narrow. */
function drawBeam(fb: Framebuffer, haze: CloudLayer | null, cx: number, cy: number, ux: number, uy: number, reach: number, strength: number): void {
  const f = CLOUD_FACTOR
  if (haze !== null) {
    for (let t = 4; t < reach; t += 2.5) {
      const u = t / reach
      const sigma = (1.4 + BEAM_HALF_ANGLE * t * BEAM_SOFT) / f
      haze.depositBlob((cx + ux * t) / f, (cy + uy * t) / f, sigma, 0.55, 0.85, 1, 0.17 * strength * Math.pow(1 - u, 1.4) * (1 + 1.5 * (1 - u)))
    }
  }
  const root = Math.min(reach, 34)
  for (let t = 5; t < root; t++) {
    const u = 1 - t / root
    const w = 0.6 + BEAM_HALF_ANGLE * t
    for (let k = -Math.ceil(w); k <= Math.ceil(w); k++) {
      const across = 1 - Math.abs(k) / (w + 0.6)
      if (across > 0) {
        conePoint(fb, cx, cy, ux, uy, t, k, 0.55 * strength * u * across * (haze === null ? 1.6 : 1), u > 0.55 ? C.ice : C.cyan)
      }
    }
  }
}

/* The beam shows while the neutron star is a pulsar; its strength falls toward the death line, so a pulsar about to fade is a faint cone. */
export function drawNeutronClose(fb: Framebuffer, haze: CloudLayer | null, cx: number, cy: number, radius: number, look: NeutronLook): void {
  const R = Math.max(2, radius)
  if (!look.pulsar) {
    drawSphere(fb, cx, cy, R, COLD_SPHERE, SPHERE_LEVEL)
    emitDisc(fb, cx, cy, R * 1.4, C.slate, 0.05)
    return
  }
  const cos = Math.cos(look.angle)
  const sin = Math.sin(look.angle)
  const flash = Math.pow(Math.max(0, cos), FLASH_POWER)
  const strength = Math.min(1, Math.max(BEAM_FADE_FROM, look.strength))
  drawBeam(fb, haze, cx, cy, cos, sin, look.reach, strength)
  drawBeam(fb, haze, cx, cy, -cos, -sin, look.reach, strength)
  drawSphere(fb, cx, cy, R, HOT_SPHERE, 1)
  if (haze !== null) {
    haze.depositBlob(cx / CLOUD_FACTOR, cy / CLOUD_FACTOR, (R * 2.6) / CLOUD_FACTOR, 0.55, 0.8, 1, 0.45 + 0.4 * flash)
  } else {
    emitDisc(fb, cx, cy, R * 2.2, C.cyan, 0.3 + 0.5 * flash)
  }
  emitDisc(fb, cx, cy, R * 1.4, C.ice, 0.35 + 0.5 * flash)
}
