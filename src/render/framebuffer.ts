import { PALETTE_ABGR, PALETTE_RGB } from './palette'

export class Framebuffer {
  width: number
  height: number
  pixels: Uint8Array
  emissive: Float32Array

  constructor(width: number, height: number) {
    this.width = width
    this.height = height
    this.pixels = new Uint8Array(width * height)
    this.emissive = new Float32Array(width * height * 3)
  }

  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) {
      return
    }
    this.width = width
    this.height = height
    this.pixels = new Uint8Array(width * height)
    this.emissive = new Float32Array(width * height * 3)
  }

  clear(index = 0): void {
    this.pixels.fill(index)
    this.emissive.fill(0)
  }

  set(x: number, y: number, index: number): void {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) {
      return
    }
    this.pixels[iy * this.width + ix] = index
  }

  get(x: number, y: number): number {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) {
      return -1
    }
    return this.pixels[iy * this.width + ix]
  }

  emit(x: number, y: number, index: number, strength: number): void {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) {
      return
    }
    const o = (iy * this.width + ix) * 3
    const p = index * 3
    this.emissive[o] += (PALETTE_RGB[p] / 255) * strength
    this.emissive[o + 1] += (PALETTE_RGB[p + 1] / 255) * strength
    this.emissive[o + 2] += (PALETTE_RGB[p + 2] / 255) * strength
  }

  emitRgb(x: number, y: number, rgb: readonly number[], strength: number): void {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) {
      return
    }
    const o = (iy * this.width + ix) * 3
    this.emissive[o] += rgb[0] * strength
    this.emissive[o + 1] += rgb[1] * strength
    this.emissive[o + 2] += rgb[2] * strength
  }

  toRGBA(out: Uint8Array | Uint8ClampedArray): void {
    const n = this.width * this.height
    if (out.byteLength < n * 4) {
      throw new RangeError('Framebuffer.toRGBA: output buffer is too small')
    }
    const view = new Uint32Array(out.buffer, out.byteOffset, n)
    for (let i = 0; i < n; i++) {
      view[i] = PALETTE_ABGR[this.pixels[i]]
    }
  }
}
