import { CLOUD_BLUR_REACH, CLOUD_BLUR_SIGMA } from './cloudBlur.constants'

function weightsOf(sigma: number, reach: number): Float32Array {
  const out = new Float32Array(2 * reach + 1)
  let sum = 0
  for (let k = -reach; k <= reach; k++) {
    const w = Math.exp(-(k * k) / (2 * sigma * sigma))
    out[k + reach] = w
    sum += w
  }
  for (let k = 0; k < out.length; k++) {
    out[k] /= sum
  }
  return out
}

const WEIGHTS = weightsOf(CLOUD_BLUR_SIGMA, CLOUD_BLUR_REACH)

/* One cell by the taps in order, each tap held to the plane's edge: for the cells within reach of one. */
function edgeCell(src: Float32Array, dst: Float32Array, at: number, n: number, first: number, step: number, channels: number): void {
  for (let c = 0; c < channels; c++) {
    let sum = 0
    for (let k = -CLOUD_BLUR_REACH; k <= CLOUD_BLUR_REACH; k++) {
      sum += src[first + Math.min(n - 1, Math.max(0, at + k)) * step + c] * WEIGHTS[k + CLOUD_BLUR_REACH]
    }
    dst[first + at * step + c] = sum
  }
}

/* The same sums unrolled, for `count` cells no tap of which passes an edge. */
function innerCells(src: Float32Array, dst: Float32Array, from: number, count: number, next: number, step: number, channels: number): void {
  const w0 = WEIGHTS[0]
  const w1 = WEIGHTS[1]
  const w2 = WEIGHTS[2]
  const w3 = WEIGHTS[3]
  const w4 = WEIGHTS[4]
  const w5 = WEIGHTS[5]
  const w6 = WEIGHTS[6]
  const w7 = WEIGHTS[7]
  const w8 = WEIGHTS[8]
  const w9 = WEIGHTS[9]
  const w10 = WEIGHTS[10]
  const w11 = WEIGHTS[11]
  const w12 = WEIGHTS[12]
  for (let q = 0; q < channels; q++) {
    for (let i = 0, c = from + q; i < count; i++, c += next) {
      dst[c] =
        src[c - 6 * step] * w0 +
        src[c - 5 * step] * w1 +
        src[c - 4 * step] * w2 +
        src[c - 3 * step] * w3 +
        src[c - 2 * step] * w4 +
        src[c - step] * w5 +
        src[c] * w6 +
        src[c + step] * w7 +
        src[c + 2 * step] * w8 +
        src[c + 3 * step] * w9 +
        src[c + 4 * step] * w10 +
        src[c + 5 * step] * w11 +
        src[c + 6 * step] * w12
    }
  }
}

function pass(src: Float32Array, dst: Float32Array, w: number, h: number, horizontal: boolean, channels: number): void {
  const reach = CLOUD_BLUR_REACH
  const n = horizontal ? w : h
  const lines = horizontal ? h : w
  const step = horizontal ? 3 : w * 3
  const across = horizontal ? w * 3 : 3
  const head = Math.min(reach, n)
  const tail = Math.max(head, n - reach)
  for (let line = 0; line < lines; line++) {
    const first = line * across
    for (let at = 0; at < head; at++) {
      edgeCell(src, dst, at, n, first, step, channels)
    }
    for (let at = tail; at < n; at++) {
      edgeCell(src, dst, at, n, first, step, channels)
    }
    if (horizontal) {
      innerCells(src, dst, first + head * step, tail - head, step, step, channels)
    }
  }
  if (!horizontal) {
    for (let at = head; at < tail; at++) {
      innerCells(src, dst, at * step, lines, across, step, channels)
    }
  }
}

/* A separable Gaussian blur of a three-channel plane, in place (scratch is overwritten); the channels past `channels` are zero and stay so. A Gaussian is the one separable kernel that is round, so a blob of haze spreads as a disc; the two box passes it replaces left square contours where the haze saturates. */
export function gaussBlurPlane(plane: Float32Array, scratch: Float32Array, w: number, h: number, channels = 3): void {
  pass(plane, scratch, w, h, true, channels)
  pass(scratch, plane, w, h, false, channels)
}
