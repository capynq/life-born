import type { Screen } from '../../../base/screen'
import { BAYER } from '../../../base/math'
import { COLD } from './starless.constants'

/* A light that lifts the dark about a place of the screen. */
export interface Lifts {
  x: number
  y: number
  r: number
  much: number
}

const STEPS = 24
/* It lies on the ground, seen aslant. */
const FLAT = 0.7

/* What is left to see when the sun is out: everything drawn so far, in the light of the stars alone, but for what a light of its own lifts from it. `much` is 0 by day to 1. */
export function paintStarless(p: Screen, much: number, lights: readonly Lifts[] = []): void {
  const { px32 } = p
  const [r, g, b] = COLD.map((c) => Math.round(256 * (1 + (c - 1) * much)))
  const seen = lights.filter((k) => k.much > 0.02 && k.x > -k.r && k.y > -k.r && k.x < p.w + k.r && k.y < p.h + k.r)
  const lifted = seen.length === 0 ? null : liftOf(p, seen)
  const wide = p.w * p.fine
  for (let i = 0; i < px32.length; i++) {
    const c = px32[i]
    let R = r
    let G = g
    let B = b
    if (lifted !== null) {
      const x = i % wide
      const y = (i / wide) | 0
      const k = Math.min(STEPS, Math.floor(lifted[((y / p.fine) | 0) * p.w + ((x / p.fine) | 0)] * STEPS + BAYER[((y & 3) << 2) | (x & 3)]))
      R += ((256 - r) * k) / STEPS
      G += ((256 - g) * k) / STEPS
      B += ((256 - b) * k) / STEPS
    }
    px32[i] = (0xff000000 | ((((c >>> 16) & 255) * B >> 8) << 16) | ((((c >>> 8) & 255) * G >> 8) << 8) | ((c & 255) * R >> 8)) >>> 0
  }
}

/* How much of the dark is gone from each cell. */
function liftOf({ w, h }: Screen, lights: readonly Lifts[]): Float32Array {
  const out = new Float32Array(w * h)
  for (const { x, y, r, much } of lights) {
    for (let j = Math.max(0, Math.floor(y - r * FLAT)); j <= Math.min(h - 1, y + r * FLAT); j++) {
      for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(w - 1, x + r); i++) {
        const d = Math.hypot(i - x, (j - y) / FLAT) / r
        if (d < 1) {
          const o = j * w + i
          out[o] = Math.min(1, out[o] + much * (1 - d) ** 1.3)
        }
      }
    }
  }
  return out
}
