import { bayer, hash, mix, packed, TAU, type RGB } from '../../../base/math'
import { FORE } from '../../../land/ground/ground.constants'
import type { NearScreen, Sheet } from '../../../land/near/nearScreen'
import { CHAR, FIRE_INK, ROCK_INK, SCAR } from '../../danger.constants'

/* The hollow: how deep in it the floor begins, what its lit side and the clods on its rim are made of, how many streaks of soot there are and how far the farthest goes; and its embers. */
const HOLLOW = { floor: 0.55, far: 1.9, rays: 17, clods: 26 } as const
const LIT: RGB = [178, 140, 112]
const WALL: RGB = [104, 74, 66]
const EMBERS = 74

const inkOf = (c: RGB, a = 1): number => ((packed(c[0], c[1], c[2]) & 0xffffff) | (Math.round(a * 255) << 24)) >>> 0

/* What it is made of at a place of it, `d` 1 at its rim; 0 where the ground is seen. */
function groundAt(seed: number, i: number, j: number, grain: number): number {
  const a = Math.atan2(j, i)
  const ragged = 1 + 0.035 * Math.sin(a * 7 + seed) + 0.03 * Math.sin(a * 13 + seed * 2) + 0.02 * Math.sin(a * 29)
  const d = Math.hypot(i, j) / (SCAR.r * ragged)
  const light = j / (Math.hypot(i, j) || 1)
  if (d < HOLLOW.floor) {
    const crack = Math.abs(Math.sin(i * 0.55 + 1.7 * Math.sin(j * 0.5 + seed)) * Math.sin(j * 0.7 + 1.4 * Math.sin(i * 0.6 + seed * 3)))
    return inkOf(CHAR[crack < 0.09 ? 0 : grain < 0.3 + d * 0.6 ? 1 : 0], 0.95)
  }
  if (d < 0.9) {
    /* Its far wall lies in shade, its near one in the light. */
    const tone = (d - HOLLOW.floor) / (0.9 - HOLLOW.floor) * 0.5 + light * 0.55 + (grain - 0.5) * 0.4
    return inkOf(tone > 0.72 ? WALL : tone > 0.3 ? CHAR[2] : tone > -0.05 ? CHAR[1] : CHAR[0], 0.94)
  }
  if (d < 1.02) {
    return light < -0.1 ? inkOf(CHAR[0], 0.8) : inkOf(d < 0.97 ? LIT : WALL, 0.85)
  }
  const n = ((a + Math.PI) / TAU) * HOLLOW.rays
  const k = Math.floor(n)
  const ray = 1.12 + 0.75 * hash(k, seed) * (1 - Math.abs((n - k) * 2 - 1) ** 2)
  return d < ray && (1 - (d - 1) / (ray - 1)) * 0.9 > grain ? inkOf(CHAR[1], 0.55) : 0
}

/* Clods that were thrown up on its rim, each lit from above. */
function clods(seed: number, { w, cells }: Sheet, fine: number, mid: { x: number; y: number }): void {
  for (let k = 0; k < HOLLOW.clods; k++) {
    const a = (k / HOLLOW.clods) * TAU + hash(k, seed + 5) * 0.3
    const far = SCAR.r * (0.98 + 0.2 * hash(k, seed + 6))
    const r = (0.5 + 1.1 * hash(k, seed + 7)) * fine
    const x = mid.x + Math.cos(a) * far * fine
    const y = mid.y + Math.sin(a) * far * FORE * fine
    for (let j = Math.ceil(-r); j <= r; j++) {
      for (let i = Math.ceil(-r); i <= r; i++) {
        const d = Math.hypot(i, j * 1.3) / r
        if (d < 1) {
          cells[Math.round(y + j) * w + Math.round(x + i)] = inkOf(d > 0.8 && j > 0 ? CHAR[0] : i + j < -r * 0.25 ? LIT : i + j < r * 0.45 ? WALL : CHAR[1])
        }
      }
    }
  }
}

function made(seed: number, fine: number): Sheet {
  const wide = Math.ceil(SCAR.r * HOLLOW.far)
  const high = Math.ceil(wide * FORE)
  const w = (wide * 2 + 1) * fine
  const h = (high * 2 + 1) * fine
  const cells = new Uint32Array(w * h)
  for (let j = 0; j < h; j++) {
    const y = ((j + 0.5) / fine - 0.5 - high) / FORE
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5) / fine - 0.5 - wide
      cells[j * w + i] = x * x + y * y > wide * wide ? 0 : groundAt(seed, x, y, bayer(i, j))
    }
  }
  const sheet = { w, h, cells }
  clods(seed, sheet, fine, { x: w / 2, y: h / 2 })
  return sheet
}

/* A scar from near: its hollow is drawn once for each fineness and then laid down. */
export class NearScar {
  private readonly sheets = new Map<number, Sheet>()

  constructor(private readonly seed: number) {}

  /* `left`: how much of its embers still glows, 0 to 1. */
  paint(p: NearScreen, x: number, y: number, left: number): void {
    const { fine } = p
    const sheet = this.sheets.get(fine) ?? made(this.seed, fine)
    this.sheets.set(fine, sheet)
    p.blit(x, y, -Math.floor(sheet.w / fine / 2) * fine, -Math.floor(sheet.h / fine / 2) * fine, sheet)
    for (let k = 0; k < EMBERS; k++) {
      const a = hash(k, this.seed + 11) * TAU
      const d = Math.sqrt(hash(k, this.seed + 12)) * 0.84
      const much = left * (1.05 - d * 0.7) - hash(k, this.seed + 13) * 0.6
      if (much > 0) {
        ember(p, x + Math.cos(a) * d * SCAR.r, y + Math.sin(a) * d * SCAR.r * FORE, 0.35 + 0.75 * hash(k, this.seed + 14), much)
      }
    }
  }
}

function ember(p: NearScreen, x: number, y: number, r: number, much: number): void {
  p.spread(x - r, y - r, x + r, y + r, 1, (X, Y) => {
    const d = Math.hypot(X - x, (Y - y) * 1.4) / r
    return d > 1 ? null : FIRE_INK[d < 0.45 && much > 0.4 ? 1 : d < 0.75 && much > 0.15 ? 2 : 3]
  })
}

/* The stone that lies in it, hot veins over a rough round, `f` 1 while it is hottest. */
export function nearStone(p: NearScreen, x: number, y: number, f: number, t: number): void {
  const [wide, high] = [6, 4.6]
  p.spread(x - 7, y - 7, x + 7, y + 4, 1, (X, Y, grain) => {
    const i = X - x
    const j = Y - y + 1.5
    const a = Math.atan2(j, i)
    const d = Math.hypot(i / wide, j / high) * (1 + 0.05 * Math.sin(a * 5) + 0.04 * Math.sin(a * 9 + 1))
    if (d > 1) {
      return null
    }
    if (d > 0.93) {
      return ROCK_INK[3]
    }
    const vein = Math.abs(Math.sin(i * 0.8 + j * 1.2 + 1.2 * Math.sin(j * 1.6)))
    if (vein < 0.17 * f) {
      return FIRE_INK[0.5 + 0.5 * Math.sin(t * 2.1 + i * 0.4) > 0.5 && vein < 0.09 * f ? 0 : 1]
    }
    if (vein < 0.32 * f && grain > 0.4) {
      return FIRE_INK[3]
    }
    const tone = mix(0.75, 0.1, (i / wide + j / high + 1) / 2) + (grain - 0.5) * 0.3
    return ROCK_INK[tone > 0.62 ? 1 : tone > 0.3 ? 2 : 3]
  })
}
