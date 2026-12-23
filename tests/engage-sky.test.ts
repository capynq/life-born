import { afterEach, describe, expect, test } from 'bun:test'
import { Bloom, BLOOM_PEAK } from '../src/render/bloom'
import { Camera } from '../src/render/camera'
import { Effects } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { boilOf } from '../src/render/starTime'
import { C, PALETTE_RGB, RAMP } from '../src/render/palette'
import { stepStarTime } from '../src/render/starTime'
import { drawStar, motionTime, setTwinkleStill, twinkleWave } from '../src/render/stars'

const SIZE = 64
const CENTRE = 32
const SAMPLE_STEP_S = 0.02
const SAMPLE_END_S = 16

function peakTime(id: number): number {
  let best = 0
  let bestWave = -Infinity
  for (let t = 0; t < SAMPLE_END_S; t += SAMPLE_STEP_S) {
    const w = twinkleWave(id, t)
    if (w > bestWave) {
      bestWave = w
      best = t
    }
  }
  return best
}

function troughTime(id: number): number {
  let best = 0
  let bestWave = Infinity
  for (let t = 0; t < SAMPLE_END_S; t += SAMPLE_STEP_S) {
    const w = twinkleWave(id, t)
    if (w < bestWave) {
      bestWave = w
      best = t
    }
  }
  return best
}

function emissiveSum(fb: Framebuffer): number {
  let sum = 0
  for (let i = 0; i < fb.emissive.length; i++) {
    sum += fb.emissive[i]
  }
  return sum
}

function countIndex(fb: Framebuffer, index: number): number {
  let n = 0
  for (let i = 0; i < fb.pixels.length; i++) {
    if (fb.pixels[i] === index) {
      n++
    }
  }
  return n
}

describe('soft twinkle', () => {
  test('a core-1 star never writes white or ice at any phase', () => {
    for (let id = 1; id <= 20; id++) {
      for (let t = 0; t < SAMPLE_END_S; t += SAMPLE_STEP_S) {
        const fb = new Framebuffer(SIZE, SIZE)
        drawStar(fb, CENTRE, CENTRE, 1, 1, t, id)
        expect(countIndex(fb, C.white)).toBe(0)
        expect(countIndex(fb, C.ice)).toBe(0)
      }
    }
  })

  test('the halo breathes: it is brighter at the crest than in the trough', () => {
    const id = 7
    const crest = new Framebuffer(SIZE, SIZE)
    drawStar(crest, CENTRE, CENTRE, 2, 1, peakTime(id), id)
    const trough = new Framebuffer(SIZE, SIZE)
    drawStar(trough, CENTRE, CENTRE, 2, 1, troughTime(id), id)
    expect(emissiveSum(crest) / emissiveSum(trough)).toBeGreaterThan(1.2)
  })

  test('a cool star flares at its crest and is a plain ball in the trough', () => {
    const id = 11
    const lit = (t: number): number => {
      const fb = new Framebuffer(SIZE, SIZE)
      drawStar(fb, CENTRE, CENTRE, 4.5, 6, t, id)
      return fb.pixels.reduce((n, p) => n + (p === 0 ? 0 : 1), 0)
    }
    expect(lit(peakTime(id))).toBeGreaterThan(lit(troughTime(id)) + 6)
  })

  test('a blue star has its four spikes at all times, longer at the crest', () => {
    const id = 11
    const reach = (t: number): number => {
      const fb = new Framebuffer(SIZE, SIZE)
      drawStar(fb, CENTRE, CENTRE, 7.5, 60, t, id)
      let x = CENTRE
      while (fb.get(x + 1, CENTRE) !== 0) {
        x++
      }
      return x - CENTRE
    }
    expect(reach(troughTime(id))).toBe(11)
    expect(reach(peakTime(id))).toBe(15)
  })
})

describe('bloom tone map', () => {
  test('a saturated block never exceeds the peak and keeps the emitter colour ratios', () => {
    const fb = new Framebuffer(SIZE, SIZE)
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        fb.emit(x, y, C.starYellow, 50)
      }
    }
    const bloom = new Bloom(1)
    bloom.process(fb, 1)
    for (let i = 0; i < bloom.rgba.length; i += 4) {
      expect(Math.max(bloom.rgba[i], bloom.rgba[i + 1], bloom.rgba[i + 2])).toBeLessThanOrEqual(BLOOM_PEAK)
    }
    const c = (CENTRE * bloom.width + CENTRE) * 4
    const [r, g, b] = [bloom.rgba[c], bloom.rgba[c + 1], bloom.rgba[c + 2]]
    expect(r).toBe(BLOOM_PEAK)
    expect(g / r).toBeCloseTo(PALETTE_RGB[C.starYellow * 3 + 1] / PALETTE_RGB[C.starYellow * 3], 2)
    expect(b / r).toBeCloseTo(PALETTE_RGB[C.starYellow * 3 + 2] / PALETTE_RGB[C.starYellow * 3], 2)
  })

  test('a white emitter stays under the peak and keeps its own palette ratios', () => {
    const fb = new Framebuffer(SIZE, SIZE)
    fb.emit(CENTRE, CENTRE, C.white, 500)
    const bloom = new Bloom(1)
    bloom.process(fb, 1)
    const c = (CENTRE * bloom.width + CENTRE) * 4
    expect(bloom.rgba[c]).toBeLessThanOrEqual(BLOOM_PEAK)
    const ratio = PALETTE_RGB[C.white * 3 + 1] / PALETTE_RGB[C.white * 3]
    expect(bloom.rgba[c + 1] / bloom.rgba[c]).toBeCloseTo(ratio, 1)
  })
})

describe('softer flashes', () => {
  test('a supernova is white while it grows, then cools and is gone from over its shell', () => {
    const cam = new Camera()
    cam.setView(SIZE, SIZE)
    cam.zoom = 3
    const at = (age: number): number => {
      const effects = new Effects()
      effects.add({ kind: 'death', x: 0, y: 0, born: 0, duration: 7, shape: 'neutron', seed: 5, mass: 16, bodyId: -1, fast: false })
      effects.update(age)
      const fb = new Framebuffer(SIZE, SIZE)
      effects.draw(fb, cam, age)
      return fb.pixels[Math.round(cam.worldToScreenY(0)) * SIZE + Math.round(cam.worldToScreenX(0))]
    }
    expect(at(0.15)).toBe(C.white)
    expect([C.starRed, C.starOrange, C.starYellow] as number[]).toContain(at(1))
    expect(at(1.4)).toBe(C.void)
  })
})

describe('reduced motion holes, neutron stars and giants', () => {
  afterEach(() => {
    setTwinkleStill(false)
  })

  test('a still sky holds the stars at one moment', () => {
    setTwinkleStill(true)
    for (let k = 0; k < 200; k++) {
      expect(twinkleWave(k + 1, k * 0.37)).toBe(twinkleWave(k + 1, 0))
      expect(boilOf(k + 1, k * 0.37)).toBe(boilOf(k + 1, 0))
    }
  })

  test('a still sky stops the clock that turns black holes and neutron stars', () => {
    stepStarTime(undefined, 0)
    expect(motionTime(7.9)).toBe(7.9)
    setTwinkleStill(true)
    expect(motionTime(7.9)).toBe(motionTime(1.3))
  })
})

describe('star shapes', () => {
  test('a core-1 star writes exactly one opaque pixel', () => {
    const fb = new Framebuffer(SIZE, SIZE)
    drawStar(fb, CENTRE, CENTRE, 1, 1, 0, 5)
    let lit = 0
    for (let i = 0; i < fb.pixels.length; i++) {
      if (fb.pixels[i] !== 0) {
        lit++
      }
    }
    expect(lit).toBe(1)
  })

  test('a large star is a ball: nearly white in the middle, its own colour round it, a cooler rim', () => {
    const at = (mass: number, dx: number): number => {
      const fb = new Framebuffer(SIZE, SIZE)
      drawStar(fb, CENTRE, CENTRE, 5.5, mass, 0, 13)
      return fb.get(CENTRE + dx, CENTRE)
    }
    expect([C.starPale, C.white] as number[]).toContain(at(12, 0))
    expect([C.starRed, C.starOrange] as number[]).toContain(at(12, 5))
    expect(at(60, 0)).toBe(C.white)
    expect([C.steel, C.starBlue, C.starWhiteBlue] as number[]).toContain(at(60, 5))
    expect([C.starOrange, C.starRed, C.starDeepRed] as number[]).toContain(at(1, 0))
  })

  test('a dim point-star is dithered out in places, not a solid pixel', () => {
    const fb = new Framebuffer(SIZE, SIZE)
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        drawStar(fb, 8 + x * 3, 8 + y * 3, 1, 1, 0, 5, 0.3)
      }
    }
    let lit = 0
    for (let i = 0; i < fb.pixels.length; i++) {
      if (fb.pixels[i] !== 0) {
        lit++
      }
    }
    expect(lit).toBeGreaterThan(0)
    expect(lit).toBeLessThan(64)
  })
})

function haloDirection(mass: number): number[] {
  const id = 9
  const fb = new Framebuffer(SIZE, SIZE)
  drawStar(fb, CENTRE, CENTRE, 2, mass, troughTime(id), id)
  const o = (CENTRE * SIZE + CENTRE) * 3
  const v = [fb.emissive[o], fb.emissive[o + 1], fb.emissive[o + 2]]
  const max = Math.max(...v)
  return v.map((c) => c / max)
}

function paletteDirection(index: number): number[] {
  const rgb = [PALETTE_RGB[index * 3], PALETTE_RGB[index * 3 + 1], PALETTE_RGB[index * 3 + 2]]
  const max = Math.max(...rgb)
  return rgb.map((c) => c / max)
}

describe('halo colour', () => {
  test('a mass-1 star glows in the first ramp colour, deep red', () => {
    const got = haloDirection(1)
    const want = paletteDirection(RAMP.star[0])
    for (let c = 0; c < 3; c++) {
      expect(got[c]).toBeCloseTo(want[c], 2)
    }
  })

  test('a very massive star glows blue, not red', () => {
    const got = haloDirection(150)
    expect(got[2]).toBeGreaterThan(got[0])
  })
})
