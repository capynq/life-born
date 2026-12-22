import type { Framebuffer } from './framebuffer'

export interface SpriteBuffers {
  capacity: number
  stride: number
  size: number
  /* Whether the picture glows anywhere; while it does not, all of `emissive` is nothing. */
  live: boolean
  index: Uint8Array
  cover: Uint8Array
  emissive: Float32Array
  spanLo: Int32Array
  spanHi: Int32Array
}

export function newSpriteBuffers(): SpriteBuffers {
  return {
    capacity: 0,
    stride: 0,
    size: 0,
    live: false,
    index: new Uint8Array(0),
    cover: new Uint8Array(0),
    emissive: new Float32Array(0),
    spanLo: new Int32Array(0),
    spanHi: new Int32Array(0),
  }
}

export function ensureSprite(buf: SpriteBuffers, size: number): void {
  if (size > buf.capacity) {
    buf.capacity = size
    buf.stride = size
    buf.index = new Uint8Array(size * size)
    buf.cover = new Uint8Array(size * size)
    buf.emissive = new Float32Array(size * size * 3)
    buf.spanLo = new Int32Array(size)
    buf.spanHi = new Int32Array(size)
  }
  buf.size = size
  for (let y = 0; y < size; y++) {
    buf.cover.fill(0, y * buf.stride, y * buf.stride + size)
  }
  buf.spanLo.fill(size, 0, size)
  buf.spanHi.fill(-1, 0, size)
}

/* Puts out the glow of the picture before, if it had any. */
export function clearGlow(buf: SpriteBuffers): void {
  if (buf.live) {
    buf.emissive.fill(0)
    buf.live = false
  }
}

export function blit(fb: Framebuffer, ix: number, iy: number, buf: SpriteBuffers, glow = true): void {
  const stride = buf.stride
  const W = fb.width
  const pixels = fb.pixels
  const emissive = fb.emissive
  const index = buf.index
  const cover = buf.cover
  const sEm = buf.emissive
  const live = buf.live && glow
  for (let y = 0; y < buf.size; y++) {
    const lo = buf.spanLo[y]
    const hi = buf.spanHi[y]
    if (hi < lo) {
      continue
    }
    const fy = iy + y
    if (fy < 0 || fy >= fb.height) {
      continue
    }
    const x0 = Math.max(lo, -ix)
    const x1 = Math.min(hi, W - 1 - ix)
    for (let x = x0; x <= x1; x++) {
      const k = y * stride + x
      if (cover[k] === 0) {
        continue
      }
      const o = fy * W + ix + x
      pixels[o] = index[k]
      const e = o * 3
      const s = k * 3
      if (live) {
        emissive[e] += sEm[s]
        emissive[e + 1] += sEm[s + 1]
        emissive[e + 2] += sEm[s + 2]
      }
    }
  }
}
