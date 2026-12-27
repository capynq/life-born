import { packed, type RGB } from './math'
import type { Screen } from './screen'

/* What an ink gives to a point it is mixed into, red with blue and green apart, and how much of 256 the point keeps. */
export interface Gives {
  rest: number
  rb: number
  g: number
}

export function givesOf(c: RGB, share: number): Gives {
  const ink = packed(Math.round(c[0]), Math.round(c[1]), Math.round(c[2]))
  return { rest: 256 - share, rb: Math.imul(ink & 0xff00ff, share), g: Math.imul(ink & 0xff00, share) }
}

/* The points of a picture as numbers with a sign: the page reckons with them in half the time. */
export const signedOf = ({ px32 }: Screen): Int32Array => new Int32Array(px32.buffer, px32.byteOffset, px32.length)

/* All points of a row from one to before another. Where much of the picture is mixed, this is done here and not by a call for each. */
export function mixes(px: Int32Array, from: number, end: number, { rest, rb, g }: Gives): void {
  for (let o = from; o < end; o++) {
    const c = px[o]
    px[o] = -16777216 | (((Math.imul(c & 0xff00ff, rest) + rb) >>> 8) & 0xff00ff) | (((Math.imul(c & 0xff00, rest) + g) >>> 8) & 0xff00)
  }
}
