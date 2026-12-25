import { hash, mix } from '../../base/math'

/* Soft noise that repeats, for clouds and their shadows. */
const SIDE = 256
const MASK = SIDE - 1
const COARSEST = 4
const FINEST = 128
const FALL = 0.55

const wrapAt = (x: number, y: number, m: number, k: number): number => hash((((y % m) + m) % m) * m + (((x % m) + m) % m), k)

function octave(i: number, j: number, m: number, k: number): number {
  const u = (i / SIDE) * m
  const v = (j / SIDE) * m
  const a = Math.floor(u)
  const b = Math.floor(v)
  const f = u - a
  const h = v - b
  const s = f * f * (3 - 2 * f)
  const t = h * h * (3 - 2 * h)
  return mix(mix(wrapAt(a, b, m, k), wrapAt(a + 1, b, m, k), s), mix(wrapAt(a, b + 1, m, k), wrapAt(a + 1, b + 1, m, k), s), t)
}

function make(): Float32Array {
  const out = new Float32Array(SIDE * SIDE)
  let amp = 0.5
  for (let m = COARSEST, k = 0; m <= FINEST; m *= 2, k++, amp *= FALL) {
    for (let o = 0; o < out.length; o++) {
      out[o] += amp * octave(o % SIDE, Math.floor(o / SIDE), m, k)
    }
  }
  let lo = Infinity
  let hi = -Infinity
  for (const v of out) {
    lo = Math.min(lo, v)
    hi = Math.max(hi, v)
  }
  return out.map((v) => (v - lo) / (hi - lo))
}

export const PUFF = make()

export const puff = (x: number, y: number): number => PUFF[((y & MASK) << 8) | (x & MASK)]

/* The same without steps, for clouds that are seen large. */
export function cloud(x: number, y: number): number {
  const a = Math.floor(x)
  const b = Math.floor(y)
  const f = x - a
  const h = y - b
  return mix(mix(puff(a, b), puff(a + 1, b), f), mix(puff(a, b + 1), puff(a + 1, b + 1), f), h)
}
