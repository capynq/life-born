import { clamp01, smoothstep } from '../bangFx'
import type { CloudLayer } from '../cloudLayer'
import type { Framebuffer } from '../framebuffer'
import { HALO, RIPPLE, SOFT, SOFT_GAIN } from './bang.constants'
import type { BangField } from './bangField'
import { softColour } from './bangPaint'
import { LEAN_PAIRS, LEANS } from './bangRamps.constants'
import type { BangMoment } from './bangTime'

const BLOCK = 16
const rgb = new Float32Array(3)
const glow = new Float32Array(3)

/* The hottest plasma feeds the bloom, once for each of its blocks of 4 x 4. */
export function emitPlasma(fb: Framebuffer, field: BangField, pair: number): void {
  const { nx, ny, heat, cover } = field
  const ramp = LEANS[LEAN_PAIRS[pair][0]]
  const { width, height, emissive } = fb
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const o = j * nx + i
      const over = heat[o] - SOFT.bloomFrom
      if (over <= 0 || cover[o] <= 0) {
        continue
      }
      const x = i * 4
      const y = j * 4
      if (x >= width || y >= height) {
        continue
      }
      softColour(ramp, heat[o], rgb)
      const strength = SOFT.bloom * over * Math.min(1, cover[o]) * BLOCK
      const q = (y * width + x) * 3
      emissive[q] += rgb[0] * strength
      emissive[q + 1] += rgb[1] * strength
      emissive[q + 2] += rgb[2] * strength
    }
  }
}

/* Soft light over the dither while the plasma stands, then the ripples: the matter's own contrast, faint, where the gas is. The real gas shows only where the fog has cleared. */
export function softPlasma(clouds: CloudLayer, field: BangField, m: BangMoment, pair: number): void {
  const { width, height, backdrop, rgba } = clouds
  const { nx, heat, cover, dense, halo } = field
  const ramp = LEANS[LEAN_PAIRS[pair][0]]
  const gain = SOFT_GAIN[clouds.level]
  const ripple = rippleLevel(m.t) * gain
  const turn = smoothstep(RIPPLE.turnFrom, RIPPLE.turnTo, m.t)
  const r0 = RIPPLE.rgb[0] + (RIPPLE.lateRgb[0] - RIPPLE.rgb[0]) * turn
  const g0 = RIPPLE.rgb[1] + (RIPPLE.lateRgb[1] - RIPPLE.rgb[1]) * turn
  const b0 = RIPPLE.rgb[2] + (RIPPLE.lateRgb[2] - RIPPLE.rgb[2]) * turn
  const seen = m.gone
  softColour(ramp, HALO.heat, glow)
  for (let j = 0, q = 0; j < height; j++) {
    for (let i = 0; i < width; i++, q += 4) {
      const o = j * nx + i
      const c = clamp01((cover[o] + cover[o + 1] + cover[o + nx] + cover[o + nx + 1]) / 4)
      const h = (heat[o] + heat[o + 1] + heat[o + nx] + heat[o + nx + 1]) / 4
      const hot = c * (SOFT.coolAlpha + (SOFT.alpha - SOFT.coolAlpha) * clamp01(h * 1.6)) * gain
      const wave = ripple > 0 ? ripple * (1 - c) * smoothstep(RIPPLE.least, RIPPLE.most, dense[o]) : 0
      const round = field.lit ? halo[o] * (1 - c) * gain : 0
      const sum = hot + wave + round
      if (sum <= 0) {
        backdrop[q + 3] = 0
      } else {
        softColour(ramp, h, rgb)
        backdrop[q] = (255 * (rgb[0] * hot + r0 * wave + glow[0] * round)) / sum
        backdrop[q + 1] = (255 * (rgb[1] * hot + g0 * wave + glow[1] * round)) / sum
        backdrop[q + 2] = (255 * (rgb[2] * hot + b0 * wave + glow[2] * round)) / sum
        backdrop[q + 3] = 255 * sum
      }
      if (clouds.hasEmission) {
        rgba[q + 3] *= seen * (1 - c)
      }
    }
  }
  clouds.hasBackdrop = true
  clouds.active = true
}

export function rippleLevel(t: number): number {
  return RIPPLE.alpha * smoothstep(RIPPLE.from, RIPPLE.full, t) * (1 - smoothstep(RIPPLE.fadeFrom, RIPPLE.fadeTo, t))
}
