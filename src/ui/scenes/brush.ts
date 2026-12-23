import { bayer, rampIndex } from '../../render/dither'
import { Framebuffer } from '../../render/framebuffer'
import { C } from '../../render/palette'
import { hash32 } from '../../sim/rng'

export const SCENE_ART = 21
const TAU = 2 * Math.PI
const SKY = [C.slate, C.navy, C.steel] as const
/* A star's rim, body and heart by its heat, coolest first. */
const HEATS: readonly (readonly [number, readonly number[]])[] = [
  [3700, [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow]],
  [5000, [C.rust, C.starRed, C.starOrange, C.starYellow, C.starPale]],
  [6200, [C.rust, C.starOrange, C.starYellow, C.starPale, C.white]],
  [7600, [C.starOrange, C.starYellow, C.starPale, C.white, C.white]],
  [Number.POSITIVE_INFINITY, [C.teal, C.starBlue, C.starWhiteBlue, C.white, C.white]],
]

export function heatRamp(tempK: number): readonly number[] {
  return (HEATS.find(([below]) => tempK < below) ?? HEATS[HEATS.length - 1])[1]
}

export function chance(seed: number, k: number): number {
  return hash32(seed, k) / 4294967296
}

/* The hand every story scene is drawn with: palette inks on a 21 x 21 picture, shares of a pixel as an ordered dither. Coordinates are pixel centres (10 is the middle column). */
export class SceneBrush {
  readonly fb = new Framebuffer(SCENE_ART, SCENE_ART)

  dot(x: number, y: number, ink: number, share = 1): void {
    const px = Math.round(x)
    const py = Math.round(y)
    if (px >= 0 && py >= 0 && px < SCENE_ART && py < SCENE_ART && share > bayer(px, py)) {
      this.fb.pixels[py * SCENE_ART + px] = ink
    }
  }

  each(paint: (x: number, y: number) => void): void {
    for (let y = 0; y < SCENE_ART; y++) {
      for (let x = 0; x < SCENE_ART; x++) {
        paint(x, y)
      }
    }
  }

  ground(ramp: readonly number[], at: (x: number, y: number) => number): void {
    this.each((x, y) => this.dot(x, y, rampIndex(ramp, at(x, y), x, y)))
  }

  sky(seed: number, count = 9): void {
    this.fb.clear(C.void)
    for (let k = 0; k < count; k++) {
      this.dot(Math.floor(chance(seed, k) * SCENE_ART), Math.floor(chance(seed, k + 50) * SCENE_ART), SKY[k % SKY.length])
    }
  }

  /* A lit ball: its light comes from (lx, ly), its shadow never falls under `least`. */
  ball(cx: number, cy: number, r: number, ramp: readonly number[], lx: number, ly: number, least = 0.12): void {
    this.each((x, y) => {
      const dx = (x - cx) / r
      const dy = (y - cy) / r
      const d2 = dx * dx + dy * dy
      if (d2 < 1) {
        this.dot(x, y, rampIndex(ramp, least + (1 - least) * Math.max(0, dx * lx + dy * ly + Math.sqrt(1 - d2) * 0.55), x, y))
      }
    })
  }

  star(cx: number, cy: number, r: number, tempK: number, halo = 4): void {
    const ramp = heatRamp(tempK)
    this.each((x, y) => {
      const d = Math.hypot(x - cx, y - cy)
      if (d < r) {
        this.dot(x, y, rampIndex(ramp, 0.45 + 0.6 * Math.sqrt(1 - (d / r) ** 2), x, y))
      } else if (d < r + halo) {
        this.dot(x, y, ramp[d < r + halo * 0.4 ? 1 : 0], 0.75 * (1 - (d - r) / halo) ** 1.3)
      }
    })
  }

  ring(cx: number, cy: number, r: number, ink: number, share = 1, squash = 1, from = 0, turn = TAU): void {
    const steps = Math.ceil(r * 8)
    for (let k = 0; k < steps; k++) {
      const a = from + (k / steps) * turn
      this.dot(cx + r * Math.cos(a), cy + r * squash * Math.sin(a), ink, share)
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, ink: number, share = 1): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let k = 0; k <= steps; k++) {
      this.dot(x0 + ((x1 - x0) * k) / steps, y0 + ((y1 - y0) * k) / steps, ink, share)
    }
  }

  /* Rays from a point, every other one shorter, through `inks` from the middle out. */
  burst(cx: number, cy: number, r: number, inks: readonly number[], turn = 0): void {
    for (let k = 0; k < 8; k++) {
      const a = turn + (k / 8) * TAU
      const long = r * (k % 2 === 1 ? 0.62 : 1)
      for (let q = 1; q < long; q += 0.7) {
        this.dot(cx + q * Math.cos(a), cy + q * Math.sin(a), inks[Math.min(inks.length - 1, Math.floor((q / long) * inks.length))])
      }
    }
  }

  stamp(x0: number, y0: number, rows: readonly string[], inks: Readonly<Record<string, number>>): void {
    rows.forEach((row, y) => {
      ;[...row].forEach((letter, x) => {
        if (inks[letter] !== undefined) {
          this.dot(x0 + x, y0 + y, inks[letter])
        }
      })
    })
  }

  galaxy(cx: number, cy: number, r: number, arms: readonly number[], heart: readonly number[], seed: number, squash = 0.62, tilt = -0.45): void {
    const phase = chance(seed, 1) * TAU
    this.each((x, y) => {
      const dx = x - cx
      const dy = y - cy
      const a = dx * Math.cos(tilt) + dy * Math.sin(tilt)
      const b = (dy * Math.cos(tilt) - dx * Math.sin(tilt)) / squash
      const d = Math.hypot(a, b) / r
      if (d > 1.1) {
        return
      }
      const arm = 0.5 + 0.5 * Math.cos(2 * (Math.atan2(b, a) - phase - 2.6 * Math.log(d + 0.12)))
      const light = Math.exp(-d * 1.5) * (0.25 + 1.2 * arm ** 2) * (d < 1 ? 1 : 0.4)
      if (d < 0.26) {
        this.dot(x, y, rampIndex(heart, 1.1 - d * 2.6, x, y))
      } else if (light > 0.1) {
        this.dot(x, y, rampIndex(arms, light * 1.35, x, y))
      }
    })
  }
}
