import { bayer, clamp, hash, mix, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { BOW, FLASH_LIGHT, SHINE, THREAD } from './look.constants'

const WHITE: RGB = [255, 255, 255]

/* One cell of light in a few steps of brightness; past 1 it goes over into white. */
export function shine(s: Screen, x: number, y: number, c: RGB, a: number): void {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const b = Math.min(1, Math.floor(a * SHINE.shades + bayer(i, j)) / SHINE.shades)
  if (b <= 0) {
    return
  }
  const white = clamp((a - SHINE.white) / SHINE.over)
  s.add(i, j, mix(c[0], 255, white), mix(c[1], 255, white), mix(c[2], 255, white), b)
}

/* A bow of light round a place: open so far to both sides of `dir`, thick in its middle, and thinning to nothing. */
export function paintBow(s: Screen, x: number, y: number, { dir, r, open, thick }: { dir: number; r: number; open: number; thick: number }, c: RGB, b: number): void {
  if (b < BOW.least || r < 1) {
    return
  }
  const n = Math.ceil(open * r * BOW.dots)
  for (let k = -n; k <= n; k++) {
    const a = dir + (open * k) / n
    const edge = Math.sqrt(1 - (k / n) ** 2)
    const deep = Math.max(1, thick * edge)
    const co = Math.cos(a)
    const si = Math.sin(a)
    for (let q = 0; q < deep; q++) {
      shine(s, x + co * (r - q), y + si * (r - q), c, b * edge * (1 - (BOW.inner * q) / deep))
    }
  }
}

/* A line of light, bright where it begins and thick there, gone where it ends. */
export function paintRay(s: Screen, x: number, y: number, { dir, long, root }: { dir: number; long: number; root: number }, c: RGB, b: number): void {
  const co = Math.cos(dir)
  const si = Math.sin(dir)
  for (let d = 0; d < long; d++) {
    const f = 1 - d / long
    const half = Math.round(root * f * f)
    for (let k = -half; k <= half; k++) {
      shine(s, x + co * d - si * k, y + si * d + co * k, c, b * f * f * (k === 0 ? 1 : 0.7))
    }
  }
}

/* The flash as she goes or comes: a star with four arms, the long ones along her way. `f` 0 to 1, how far it is over. */
export function paintFlash(s: Screen, x: number, y: number, way: number, size: number, f: number, c: RGB): void {
  if (f < 0 || f >= 1) {
    return
  }
  const { fades, glow, heart, along, across } = FLASH_LIGHT
  const b = (1 - f) ** fades
  s.glow(x, y, size * (glow.from + glow.grows * f), c, glow.bright * b, glow.shades)
  s.glow(x, y, size * heart.wide * b + 2, WHITE, b, heart.shades)
  for (const side of [0, Math.PI]) {
    paintRay(s, x, y, { dir: way + side, long: size * (along.from + along.grows * Math.sqrt(f)), root: along.root }, c, along.bright * b)
    paintRay(s, x, y, { dir: way + side + Math.PI / 2, long: size * (across.from + across.grows * f), root: across.root }, c, across.bright * b)
  }
}

/* What is left of her way: strands that part from one another and go out, the far end first. `f` 0 to 1, how far it is over. */
export function paintThread(s: Screen, x: number, y: number, { way, long, seed }: { way: number; long: number; seed: number }, f: number, c: RGB): void {
  if (f < 0 || f >= 1) {
    return
  }
  const co = Math.cos(way)
  const si = Math.sin(way)
  for (let q = 0; q < THREAD.strands; q++) {
    const lean = (hash(seed + q, 31) - 0.5) * 2
    const end = long * (1 - f * mix(THREAD.ends, 1, hash(seed + q, 32)))
    for (let d = 0; d < end; d++) {
      const g = d / long
      const off = lean * f * (THREAD.parts + THREAD.waves * Math.sin(g * THREAD.turns + seed + q * 2)) * Math.min(1, g * THREAD.root)
      const ember = hash((d >> 1) + q * 4099, seed & 1023)
      if (ember < f * THREAD.embers) {
        continue
      }
      shine(s, x + co * d - si * off, y + si * d + co * off, c, (1 - g) * (1 - f) * (q === 0 ? THREAD.first : THREAD.others))
    }
  }
}
