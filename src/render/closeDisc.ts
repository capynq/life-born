import { hash32 } from '../sim/rng'
import type { Framebuffer } from './framebuffer'
import { bayer } from './dither'
import { C } from './palette'
import type { DiscPhase } from './closeSelfTypes'

/* The disc around a young star while its slots are still forming, drawn dim: an inclined ring of gas, brighter and warmer toward the star, split by the dark mid-plane across it; or, when only rocky slots are forming, one thin faint belt of debris. It comes in two halves so the star can be drawn between them: the far half behind it, the near half in front. */

const INNER = 1.8
const OUTER = 5
const BELT_FROM = 3.6
const BELT_TO = 4.2
const INCLINATION_COS = 0.28
const TILT = -0.22
const LANE = 0.055
const RAMP = [C.abyss, C.maroon, C.rust, C.ember] as const

export function drawDiscHalf(fb: Framebuffer, cx: number, cy: number, R: number, phase: DiscPhase, near: boolean, time: number): void {
  const out = (phase === 'gas' ? OUTER : BELT_TO) * R
  const reach = Math.ceil(out) + 2
  const cos = Math.cos(TILT)
  const sin = Math.sin(TILT)
  const x0 = Math.max(0, Math.floor(cx - reach))
  const x1 = Math.min(fb.width - 1, Math.ceil(cx + reach))
  const y0 = Math.max(0, Math.floor(cy - reach))
  const y1 = Math.min(fb.height - 1, Math.ceil(cy + reach))
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const u = dx * cos + dy * sin
      const v = (-dx * sin + dy * cos) / INCLINATION_COS
      if (near !== (v > 0)) {
        continue
      }
      const r = Math.hypot(u, v) / R
      const o = y * fb.width + x
      if (phase === 'belt') {
        if (r < BELT_FROM || r > BELT_TO) {
          continue
        }
        const grain = hash32(x * 73856093, y * 19349663 + 7) / 4294967296
        if (grain > 0.32 || (Math.abs(v) / R < LANE * 2 && !near)) {
          continue
        }
        fb.pixels[o] = grain > 0.1 ? C.maroon : C.rust
        continue
      }
      if (r < INNER || r > OUTER) {
        continue
      }
      const t = 1 - (r - INNER) / (OUTER - INNER)
      const angle = Math.atan2(v, u)
      const streak = 0.5 + 0.5 * Math.sin(angle * 5 + r * 2.4 - time * 0.4 + (hash32(Math.floor(r * 3), 11) & 255) / 40)
      const lane = Math.abs(v) / R < LANE * (1 + 2 * t) ? 0.25 : 1
      const level = Math.min(1, Math.max(0, (0.25 + 0.75 * t * t) * (0.55 + 0.45 * streak) * lane))
      const s = level * (RAMP.length - 1)
      const i = Math.floor(s)
      const pick = i >= RAMP.length - 1 ? RAMP[RAMP.length - 1] : s - i > bayer(x, y) ? RAMP[i + 1] : RAMP[i]
      if (pick !== C.abyss) {
        fb.pixels[o] = pick
      }
    }
  }
}
