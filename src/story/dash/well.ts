import { bayer, clamp, smooth, TAU, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { METAL, WELL } from './dash.constants'

const GOLD: RGB = [255, 216, 130]
const RED: RGB = [226, 74, 56]
const LIT: RGB = [255, 210, 120]
const LOW: RGB = [255, 80, 50]

export const within = (i: number, j: number, r: number): boolean => i * i + j * j <= r * r + r * 0.6

/* The dark bowl behind a window's glass. */
export function well(p: Screen, x: number, y: number, r: number): void {
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      if (within(i, j, r)) {
        p.ink(x + i, y + j, WELL[clamp(Math.floor(1.2 + (j / r) * 1.1 + bayer(i + 32, j + 32) * 0.6), 0, 2)])
      }
    }
  }
}

/* How strongly a window calls for what it shows: a slow red breath, once in three seconds. */
export const lowOf = (left: number, t: number): number => (1 - smooth(0.1, 0.3, left)) * (0.45 + 0.55 * Math.sin(t * 2.2) ** 2)

/* The ring round a window: gold when something was just brought, a slow red breath when little is left. */
export function rim(p: Screen, x: number, y: number, r: number, lit: number, low: number): void {
  for (let a = 0; a < 120; a++) {
    const c = Math.cos((a / 120) * TAU)
    const n = Math.sin((a / 120) * TAU)
    const k = clamp(Math.floor(3.2 - (c + n) * 1.6), 0, 5)
    for (let d = 0; d < 2; d++) {
      const i = Math.round(x + c * (r + 1 + d))
      const j = Math.round(y + n * (r + 1 + d))
      p.ink(i, j, METAL[clamp(k - d, 0, 5)])
      if (lit > 0) {
        p.ink(i, j, GOLD, lit * 0.8)
      } else if (low > 0.02) {
        p.ink(i, j, RED, low * 0.8)
      }
    }
  }
  /* The glass over it. */
  for (let a = 0; a < 9; a++) {
    const w = 3.55 + a * 0.1
    p.add(Math.round(x + Math.cos(w) * (r - 2.5)), Math.round(y + Math.sin(w) * (r - 2.5)), 220, 240, 255, 0.42)
  }
}

/* The light a calling window throws, past the sill too. */
export function rimLight(p: Screen, x: number, y: number, r: number, lit: number, low: number): void {
  if (lit > 0) {
    p.glow(x, y, r * 2.2, LIT, lit * 0.4, 5)
  } else if (low > 0.02) {
    p.glow(x, y, r * 1.8, LOW, low * 0.25, 4)
  }
}
