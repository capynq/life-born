import { describe, expect, test } from 'bun:test'
import { Bloom, BLOOM_PEAK, blurPass } from '../src/render/bloom'
import { Framebuffer } from '../src/render/framebuffer'
import { reachRing } from '../src/render/galaxyBordersCore'
import { gaussBlurPlane } from '../src/render/cloudBlur'
import { CLOUD_BLUR_REACH, CLOUD_BLUR_SIGMA } from '../src/render/cloudBlur.constants'
import { StepBack } from '../src/render/glass/stepBack'
import { PALETTE_RGB } from '../src/render/palette'
import { bandAt, placeBands } from '../src/render/plateBands'
import { MAP_EDGE_STEPS, PLATE_BAND_BITS } from '../src/render/plates.constants'
import { emitHalo } from '../src/render/starGlow'

let seed = 7
const rnd = (): number => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const plane = (w: number, h: number): Float32Array => Float32Array.from({ length: w * h * 3 }, () => (rnd() < 0.5 ? 0 : rnd() * 3))
const SIZES = [[1, 1], [3, 2], [5, 9], [13, 13], [30, 7]] as const

function along(src: Float32Array, w: number, h: number, horizontal: boolean, taps: readonly number[], mean: (sum: number) => number): Float32Array<ArrayBuffer> {
  const reach = (taps.length - 1) / 2
  return Float32Array.from(src, (_, i) => {
    const x = Math.floor(i / 3) % w
    const y = Math.floor(i / 3 / w)
    let sum = 0
    for (let k = -reach; k <= reach; k++) {
      const sx = horizontal ? Math.min(w - 1, Math.max(0, x + k)) : x
      const sy = horizontal ? y : Math.min(h - 1, Math.max(0, y + k))
      sum += src[(sy * w + sx) * 3 + (i % 3)] * taps[k + reach]
    }
    return mean(sum)
  })
}

describe('the unrolled blurs', () => {
  test('the cloud blur equals the plain tap by tap one', () => {
    const raw = Array.from({ length: 2 * CLOUD_BLUR_REACH + 1 }, (_, k) => Math.exp(-((k - CLOUD_BLUR_REACH) ** 2) / (2 * CLOUD_BLUR_SIGMA ** 2)))
    const total = raw.reduce((a, b) => a + b, 0)
    const taps = [...Float32Array.from(Float32Array.from(raw), (v) => v / total)]
    for (const [w, h] of SIZES) {
      const got = plane(w, h)
      const want = along(along(got, w, h, true, taps, (s) => s), w, h, false, taps, (s) => s)
      gaussBlurPlane(got, new Float32Array(got.length), w, h)
      expect(got).toEqual(want)
    }
  })

  test('the bloom mean equals the plain one', () => {
    for (const [w, h] of SIZES) {
      for (const horizontal of [true, false]) {
        const src = plane(w, h)
        const got = new Float32Array(src.length)
        blurPass(src, got, w, h, horizontal)
        expect(got).toEqual(along(src, w, h, horizontal, [1, 1, 1, 1, 1], (s) => s * (1 / 5)))
      }
    }
  })

  test('a whole block of four is averaged row by row', () => {
    const fb = new Framebuffer(16, 16)
    fb.emissive.set(plane(16, 16))
    let cells: Float32Array<ArrayBuffer> = Float32Array.from({ length: 48 }, (_, i) => {
      let sum = 0
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          sum += fb.emissive[((Math.floor(i / 12) * 4 + y) * 16 + (Math.floor(i / 3) % 4) * 4 + x) * 3 + (i % 3)]
        }
      }
      return sum / 16
    })
    for (const horizontal of [true, false, true, false]) {
      cells = along(cells, 4, 4, horizontal, [1, 1, 1, 1, 1], (s) => s * (1 / 5))
    }
    const bloom = new Bloom(4)
    bloom.process(fb)
    const want = new Uint8ClampedArray(64)
    for (let i = 0; i < 16; i++) {
      const rgb = [0, 1, 2].map((c) => cells[i * 3 + c] * 1.1)
      const m = Math.max(...rgb)
      const scale = m > 0 ? (BLOOM_PEAK * (1 - Math.exp(-m))) / m : 0
      want.set([rgb[0] * scale, rgb[1] * scale, rgb[2] * scale, 255], i * 4)
    }
    expect(bloom.rgba).toEqual(want)
  })
})

test('a halo equals its light summed pixel by pixel', () => {
  for (let i = 0; i < 200; i++) {
    const r = 0.3 + rnd() * 30
    const [sx, sy, ink, strength] = [rnd() * 60 - 10, rnd() * 50 - 10, Math.floor(rnd() * 16), rnd()]
    const got = new Framebuffer(40, 30)
    emitHalo(got, sx, sy, r, ink, strength)
    const want = new Framebuffer(40, 30)
    const halves = Math.max(1, Math.round(r * 2))
    const reach = Math.ceil(halves / 2)
    const rgb = [0, 1, 2].map((c) => (PALETTE_RGB[ink * 3 + c] / 255) * strength)
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const f = Math.fround(Math.max(0, 1 - Math.hypot(dx, dy) / (halves / 2)) ** 2)
        const x = Math.round(sx) + dx
        const y = Math.round(sy) + dy
        if (f > 0 && x >= 0 && y >= 0 && x < 40 && y < 30) {
          rgb.forEach((v, c) => (want.emissive[(y * 40 + x) * 3 + c] += v * f))
        }
      }
    }
    expect(got.emissive).toEqual(want.emissive)
  }
})

test('a reach halo can light only between its ring', () => {
  const disc = Array.from({ length: 32 }, () => 20 + rnd() * 5)
  expect(reachRing(disc, disc)).toBeNull()
  const outer = [...disc]
  outer[0] = 60
  const ring = reachRing(disc, outer)!
  expect(Math.sqrt(ring.from2)).toBeCloseTo(Math.min(disc[31], disc[0], disc[1]), 5)
  expect(Math.sqrt(ring.to2)).toBeCloseTo(60, 5)
})

test('the art steps back four pixels at a time as it did one at a time', () => {
  for (const [w, h] of [[24, 10], [7, 3], [1, 1]] as const) {
    const fb = new Framebuffer(w, h)
    const back = new StepBack()
    fb.pixels.set(Array.from({ length: w * h }, () => Math.floor(rnd() * 16)))
    back.begin(fb)
    back.keepDrawn(fb, () => {
      fb.pixels[w * h - 1] = 17
      fb.pixels[0] = 18
    })
    const before = fb.pixels.slice()
    back.apply(fb, 0)
    const alone = before.map((ink) => {
      const one = new Framebuffer(1, 1)
      const step = new StepBack()
      one.pixels[0] = ink
      step.begin(one)
      step.apply(one, 0)
      return one.pixels[0]
    })
    alone[w * h - 1] = 17
    alone[0] = 18
    expect(fb.pixels).toEqual(alone)
  }
})

test('a plate has fewer bands than its tables hold, at every radius', () => {
  for (let R = 1; R < 500; R++) {
    for (const derelict of [true, false]) {
      placeBands(R, derelict, Math.min(1, Math.max(0, (R - 30) / 22)), [0, 1, 2, 3, 4])
      expect(bandAt[MAP_EDGE_STEPS]).toBeLessThan(1 << PLATE_BAND_BITS)
    }
  }
})
