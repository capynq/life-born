/* The 4 x 4 ordered dither, 0 to 1, the same one Explore paints with. */
export { bayer, BAYER4 as BAYER } from '../../render/dither'

export type RGB = readonly [number, number, number]

export const TAU = Math.PI * 2

export function hex(s: string): RGB {
  return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)]
}

export const ramp = (...colours: string[]): readonly RGB[] => colours.map(hex)

/* One opaque cell as the picture holds it. */
export const packed = (r: number, g: number, b: number): number => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0

/* One opaque cell laid over another: `share` runs from 0, all the first, to 256, all the second. */
export function blended(a: number, b: number, share: number): number {
  const rest = 256 - share
  const rb = ((Math.imul(a & 0xff00ff, rest) + Math.imul(b & 0xff00ff, share)) >>> 8) & 0xff00ff
  const g = ((Math.imul(a & 0xff00, rest) + Math.imul(b & 0xff00, share)) >>> 8) & 0xff00
  return (0xff000000 | rb | g) >>> 0
}

export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v)

export function smooth(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t

export const wrap = (v: number, n: number): number => ((v % n) + n) % n

/* The shorter way round from one heading to another. */
export function turnTo(from: number, to: number): number {
  const d = (to - from) % TAU
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d
}

/* The turn between two headings, followed on from what it was a moment ago: it grows past half a turn and never leaps to the other side. */
export function turnOn(turned: number, from: number, to: number): number {
  return turned + turnTo(turned, to - from)
}

/* A fixed number from 0 to 1 for a whole number and a salt. */
export function hash(n: number, salt = 0): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 0x7f4a, 0xc2b2ae35)
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

/* The brighter of two cells, channel by channel. */
export const lighter = (a: number, b: number): number => ((0xff000000 | Math.max(a & 0xff0000, b & 0xff0000) | Math.max(a & 0xff00, b & 0xff00) | Math.max(a & 0xff, b & 0xff)) >>> 0)
