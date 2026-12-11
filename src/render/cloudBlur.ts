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

function pass(src: Float32Array, dst: Float32Array, w: number, h: number, horizontal: boolean): void {
  const reach = CLOUD_BLUR_REACH
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0
      let g = 0
      let b = 0
      for (let k = -reach; k <= reach; k++) {
        const sx = horizontal ? Math.min(w - 1, Math.max(0, x + k)) : x
        const sy = horizontal ? y : Math.min(h - 1, Math.max(0, y + k))
        const s = (sy * w + sx) * 3
        const wk = WEIGHTS[k + reach]
        r += src[s] * wk
        g += src[s + 1] * wk
        b += src[s + 2] * wk
      }
      const o = (y * w + x) * 3
      dst[o] = r
      dst[o + 1] = g
      dst[o + 2] = b
    }
  }
}

/* A separable Gaussian blur of a three-channel plane, in place (scratch is overwritten). A Gaussian is the one separable kernel that is round, so a blob of haze spreads as a disc; the two box passes it replaces left square contours where the haze saturates. */
export function gaussBlurPlane(plane: Float32Array, scratch: Float32Array, w: number, h: number): void {
  pass(plane, scratch, w, h, true)
  pass(scratch, plane, w, h, false)
}
