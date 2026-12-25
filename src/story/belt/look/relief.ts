import { clamp, hash, mix, smooth, TAU } from '../../base/math'
import type { Outline } from './shape'
import { AT_ONCE, FACES, FLAT, PITS, SHEETS } from './look.constants'

/* A line of ore through the stone, in cells of its ground. */
export interface Vein {
  x: number
  y: number
  way: number
  long: number
  seed: number
}

/* Soft lumps of one size, 0 to 1. */
function puff(x: number, y: number, salt: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = smooth(0, 1, x - i)
  const v = smooth(0, 1, y - j)
  const n = i * 131 + j * 7919
  return mix(mix(hash(n, salt), hash(n + 131, salt), u), mix(hash(n + 7919, salt), hash(n + 8050, salt), u), v)
}

/* A great rock as a relief, of which any light can be asked at any moment: of each cell the way it leans, and how light its stone is. `scale` is how many of its cells go to one of the ground. */
export class Relief {
  /* All of it is there. */
  ready = false
  readonly w: number
  readonly h: number
  /* Lean to the right, down and toward us, then the stone: 0 nothing, above it stone, below it ore. */
  readonly cells: Int8Array
  private readonly high: Float32Array

  constructor(private readonly line: Outline, readonly scale: number, private readonly veins: readonly Vein[]) {
    const half = Math.ceil(line.shape.r * 1.1 * scale) + 1
    this.w = half * 2 + 1
    this.h = Math.ceil(half * FLAT) * 2 + 1
    this.cells = new Int8Array(this.w * this.h * 4)
    this.high = new Float32Array(this.w * this.h).fill(-1)
  }

  *making(): Generator<void> {
    yield* this.rows((i, j, o) => this.lift(i, j, o))
    yield* this.pits()
    const faces = this.faces()
    yield* this.rows((i, j, o) => this.lean(i, j, o, faces))
    for (const vein of this.veins) {
      yield* this.vein(vein)
    }
    this.ready = true
  }

  private *rows(each: (i: number, j: number, o: number) => void): Generator<void> {
    let n = 0
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        each(i, j, j * this.w + i)
      }
      n += this.w
      if (n > AT_ONCE) {
        n = 0
        yield
      }
    }
  }

  private lift(i: number, j: number, o: number): void {
    const { line, scale, w, h } = this
    const { r, seed } = line.shape
    const u = (i - (w >> 1)) / scale
    const v = (j - (h >> 1)) / scale
    const far = Math.hypot(u, v / FLAT)
    if (far > r * 1.1) {
      return
    }
    const d = far / line.edge(Math.atan2(v / FLAT, u))
    if (d >= 1) {
      return
    }
    let up = r * 0.62 * Math.pow(1 - d * d, 0.46)
    for (const [size, by, least] of [[0.3, 0.17, 0], [0.11, 0.075, 0], [0.042, 0.026, 0.2], [0.0125, 0.0062, 0.45]]) {
      if (scale > least) {
        up += (puff(u / (r * size) + 40, v / (r * size) + 40, seed + Math.round(size * 1e4)) - 0.5) * r * by
      }
    }
    this.high[o] = Math.max(0.01, up)
  }

  /* Where smaller ones struck it: a bowl with a low rim. */
  private *pits(): Generator<void> {
    const { line: { shape: { r, seed } }, scale, w, h, high } = this
    for (let k = 0; k < PITS.few; k++) {
      const a = hash(k, seed + 40) * TAU
      const d = Math.sqrt(hash(k, seed + 41)) * r * 0.92
      const size = r * (PITS.least + PITS.more * hash(k, seed + 42) ** 2.4)
      const cx = (w >> 1) + Math.cos(a) * d * scale
      const cy = (h >> 1) + Math.sin(a) * d * FLAT * scale
      const reach = Math.ceil(size * scale * 1.35)
      for (let j = Math.max(0, Math.floor(cy - reach)); j <= Math.min(h - 1, cy + reach); j++) {
        for (let i = Math.max(0, Math.floor(cx - reach)); i <= Math.min(w - 1, cx + reach); i++) {
          const f = Math.hypot(i - cx, j - cy) / (size * scale)
          const o = j * w + i
          if (f < 1.35 && high[o] >= 0) {
            high[o] += f < 1 ? -size * 0.5 * (1 - f * f) : size * 0.13 * (1 - Math.abs(f - 1.12) / 0.23)
          }
        }
      }
      yield
    }
  }

  /* The stone is broken into so many flat pieces, each with its own lean. */
  private faces(): Float32Array {
    const { r, seed } = this.line.shape
    const out = new Float32Array(FACES * 5)
    for (let k = 0; k < FACES; k++) {
      const a = hash(k, seed + 50) * TAU
      const d = Math.sqrt(hash(k, seed + 51)) * r
      out.set([Math.cos(a) * d, Math.sin(a) * d * FLAT, (hash(k, seed + 52) - 0.5) * 0.66, (hash(k, seed + 53) - 0.5) * 0.66, hash(k, seed + 54)], k * 5)
    }
    return out
  }

  private slope(o: number, step: number): number {
    const { high } = this
    const [a, b, c] = [high[o - step] ?? -1, high[o], high[o + step] ?? -1]
    const d = c < 0 ? (b - (a < 0 ? b : a)) - 2.4 / this.scale : a < 0 ? c - b + 2.4 / this.scale : (c - a) / 2
    return clamp(d * this.scale, -3, 3)
  }

  private lean(i: number, j: number, o: number, faces: Float32Array): void {
    if (this.high[o] < 0) {
      return
    }
    const { scale, w, h, line: { shape: { seed } } } = this
    const u = (i - (w >> 1)) / scale
    const v = (j - (h >> 1)) / scale
    const wavy = (puff(u / 26 + 40, v / 26 + 40, seed + 5) - 0.5) * 30
    let [least, next, at] = [Infinity, Infinity, 0]
    for (let k = 0; k < FACES; k++) {
      const d = (u - faces[k * 5] + wavy) ** 2 + (v - faces[k * 5 + 1] - wavy * 0.6) ** 2
      if (d < least) {
        next = least
        least = d
        at = k * 5
      } else if (d < next) {
        next = d
      }
    }
    const nu = -this.slope(o, 1) * 0.85 + faces[at + 2]
    const nv = -this.slope(o, w) * 0.85 + faces[at + 3]
    const crack = Math.sqrt(next) - Math.sqrt(least) < 1.6 && faces[at + 4] > 0.4 ? 0.6 : 1
    const stone = (0.8 + 0.34 * (puff(u / 22 + 40, v / 22 + 40, seed + 3) - 0.5) + 0.13 * (hash(i * 7 + j * 1511, seed) - 0.5) + (faces[at + 4] - 0.5) * 0.16) * crack
    this.put(o, nu, nv, Math.round(clamp(stone, 0.2, 1.1) * 100))
  }

  put(o: number, nu: number, nv: number, stone: number): void {
    const n = 127 / Math.hypot(nu, nv, 1)
    this.cells[o * 4] = nu * n
    this.cells[o * 4 + 1] = nv * n
    this.cells[o * 4 + 2] = n
    this.cells[o * 4 + 3] = stone
  }

  /* Thin sheets of ore side by side through the stone, broken here and there; the longest comes out where the lump sits. */
  private *vein(q: Vein): Generator<void> {
    const [c, n] = [Math.cos(q.way), Math.sin(q.way)]
    for (const [m, t] of SHEETS.entries()) {
      const from = t.from * q.long
      const [x, y] = [q.x + c * from - n * t.side, q.y + n * from + c * t.side]
      for (let d = 0; d < q.long * t.long; d += 0.5 / this.scale) {
        const f = d / (q.long * t.long)
        const whole = smooth(0.3, 0.46, puff(d / 9 + 9, m + 3, q.seed))
        if (whole > 0.05) {
          const at = this.crooked(q, x, y, q.way, d, m)
          this.stamp(at.x, at.y, t.wide * whole * (1 - f ** 3) * 2.9, q.seed)
        }
      }
      yield
    }
  }

  private crooked({ seed }: Vein, x: number, y: number, way: number, d: number, salt: number): { x: number; y: number } {
    const off = ((puff(d / 26 + 9, salt, seed) - 0.5) * 9 + (puff(d / 5 + 9, salt + 31, seed) - 0.5) * 5) * smooth(0, 24, d)
    return { x: x + Math.cos(way) * d - Math.sin(way) * off, y: y + Math.sin(way) * d + Math.cos(way) * off }
  }

  private stamp(x: number, y: number, r: number, seed: number): void {
    const { scale, w, h, cells } = this
    const cx = (w >> 1) + x * scale
    const cy = (h >> 1) + y * scale
    const reach = Math.max(0.5, r * scale)
    for (let j = Math.floor(cy - reach); j <= cy + reach; j++) {
      for (let i = Math.floor(cx - reach); i <= cx + reach; i++) {
        const o = j * w + i
        if (i >= 0 && j >= 0 && i < w && j < h && cells[o * 4 + 3] !== 0 && (i - cx) ** 2 + (j - cy) ** 2 <= reach * reach) {
          this.put(o, (hash(i * 3 + j * 71, seed) - 0.5) * 1.3, (hash(i * 5 + j * 31, seed) - 0.6) * 1.3, -Math.round(60 + 50 * hash(i * 13 + j * 7, seed)))
        }
      }
    }
  }
}
