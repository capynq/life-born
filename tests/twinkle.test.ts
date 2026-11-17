import { describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { drawStar, giantPulse, twinkleAngle, twinkleBright } from '../src/render/stars'

const ID_COUNT = 200
const SAMPLE_RATE_HZ = 60
const WINDOW_S = 60
const MAX_ALIGNED_FRACTION = 0.05
const ALIGNED_SHARE = 0.3
const MAX_MEAN_RESULTANT = 0.2

function ids(count: number): number[] {
  return Array.from({ length: count }, (_, i) => i + 1)
}

describe('twinkle phases', () => {
  test('phases at a fixed time are spread around the circle', () => {
    const t = 17.3
    let cos = 0
    let sin = 0
    const angles = ids(ID_COUNT).map((id) => twinkleAngle(id, t))
    for (const a of angles) {
      cos += Math.cos(a)
      sin += Math.sin(a)
    }
    const resultant = Math.hypot(cos, sin) / ID_COUNT
    expect(resultant).toBeLessThan(MAX_MEAN_RESULTANT)
  })

  test('stars do not reach their bright state together', () => {
    const list = ids(ID_COUNT)
    let alignedFrames = 0
    const frames = WINDOW_S * SAMPLE_RATE_HZ
    for (let k = 0; k < frames; k++) {
      const t = k / SAMPLE_RATE_HZ
      let bright = 0
      for (const id of list) {
        if (twinkleBright(id, t)) {
          bright++
        }
      }
      if (bright / ID_COUNT > ALIGNED_SHARE) {
        alignedFrames++
      }
    }
    expect(alignedFrames / frames).toBeLessThan(MAX_ALIGNED_FRACTION)
  })

  test('a star twinkle depends only on its id and time, not on other bodies', () => {
    const t = 12.34
    const id = 4242
    const alone = new Framebuffer(96, 96)
    drawStar(alone, 60, 48, 3, 4, t, id)

    const crowd = new Framebuffer(96, 96)
    for (let k = 0; k < 40; k++) {
      drawStar(crowd, 4 + (k % 4), 4 + Math.floor(k / 4), 1, 1 + k, t + 0.5 * k, k + 1)
    }
    drawStar(crowd, 60, 48, 3, 4, t, id)

    for (let y = 36; y <= 60; y++) {
      for (let x = 40; x <= 80; x++) {
        const p = y * 96 + x
        expect(crowd.pixels[p]).toBe(alone.pixels[p])
        for (let c = 0; c < 3; c++) {
          expect(crowd.emissive[p * 3 + c]).toBeCloseTo(alone.emissive[p * 3 + c], 9)
        }
      }
    }
  })

  test('the twinkle angle is a pure function of id and time', () => {
    expect(twinkleAngle(77, 5.5)).toBe(twinkleAngle(77, 5.5))
    expect(twinkleAngle(77, 5.5)).not.toBe(twinkleAngle(78, 5.5))
  })
})

describe('giant pulse', () => {
  test('stays within its depth around 1', () => {
    for (let k = 0; k < 500; k++) {
      const p = giantPulse(k * 0.37, k + 1)
      expect(p).toBeGreaterThanOrEqual(0.9 - 1e-9)
      expect(p).toBeLessThanOrEqual(1.1 + 1e-9)
    }
  })

  test('giants at the same instant are not all at the same pulse', () => {
    const t = 9.1
    const values = ids(ID_COUNT).map((id) => giantPulse(t, id))
    const mean = values.reduce((a, b) => a + b, 0) / values.length
    const variance = values.reduce((a, b) => a + (b - mean) * (b - mean), 0) / values.length
    expect(Math.sqrt(variance)).toBeGreaterThan(0.04)
  })
})
