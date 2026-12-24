import { bayer } from '../dither'
import { C } from '../palette'
import { LIGHT_Z, SHADED, SHADOW_EDGE, SHADOW_STEPS } from './disc.constants'
import { inkOf, NOTHING, type DiscPicture, type DiscShape } from './discPicture'
import { over } from './discStage'

/* The shadow of the giant across its disc, away from the star, laid into a second plane of the disc's picture. It is worked out anew only once the light has moved so far that the shadow's end would move by a part of a pixel. */
export function shadePicture(pic: DiscPicture, shape: DiscShape, light: { x: number; y: number }, power: number): void {
  const { r, flat, lean, inner, outer } = shape
  const fine = outer * SHADOW_STEPS
  const towardX = Math.round(light.x * fine) / fine
  const towardY = Math.round(light.y * fine) / fine
  const of = pic.shade
  if (of.x === towardX && of.y === towardY && of.power === power) {
    return
  }
  of.x = towardX
  of.y = towardY
  of.power = power
  pic.lit.set(pic.ink.subarray(0, pic.w * pic.h))
  const c = Math.cos(lean)
  const s = Math.sin(lean)
  const depth = Math.sqrt(1 - flat * flat) / flat
  const level = Math.sqrt(1 - LIGHT_Z * LIGHT_Z)
  const lx = (towardX * c + towardY * s) * level
  const ly = (towardY * c - towardX * s) * level
  /* The way from the star laid down on the disc, as far as its rim: the shadow lies along it, no wider than the one that casts it. */
  const along = ly * flat - LIGHT_Z * depth * flat
  const long = Math.hypot(lx, along) || 1
  const eu = (-lx / long) * outer
  const ew = ((-along * flat) / long) * outer
  const ex = eu * c - ew * s
  const ey = eu * s + ew * c
  const pad = r * SHADOW_EDGE[1] + 1
  const x0 = Math.floor(Math.min(0, ex) - pad) - pic.x0
  const x1 = Math.ceil(Math.max(0, ex) + pad) - pic.x0
  const y0 = Math.max(0, Math.floor(Math.min(0, ey) - pad) - pic.y0)
  const y1 = Math.min(pic.h, Math.ceil(Math.max(0, ey) + pad) - pic.y0)
  const least = (inner * inner) / (r * r)
  for (let j = y0; j < y1; j++) {
    const dy = pic.y0 + j + 0.5
    const to = Math.min(x1, pic.to[j])
    for (let i = Math.max(x0, pic.from[j]); i < to; i++) {
      const at = j * pic.w + i
      const d = pic.dust[at] / 255
      if (d <= 0) {
        continue
      }
      const dx = pic.x0 + i + 0.5
      const u = (dx * c + dy * s) / r
      const w = (dy * c - dx * s) / r
      const toward = u * lx + w * ly - w * depth * LIGHT_Z
      if (toward >= 0) {
        continue
      }
      const out2 = u * u + w * w * (1 + depth * depth)
      const off = out2 - toward * toward
      if (off >= SHADOW_EDGE[1] || out2 < least) {
        continue
      }
      const ink = inkOf(pic.tint[at], d, d * power * (SHADED + (1 - SHADED) * over(SHADOW_EDGE, off)), bayer(pic.x0 + i, pic.y0 + j))
      pic.lit[at] = ink === NOTHING ? C.void : ink
    }
  }
}
