import { afterEach, describe, expect, test } from 'bun:test'
import { Bloom, BLOOM_PEAK } from '../src/render/bloom'
import { Camera } from '../src/render/camera'
import { Effects, EFFECT_TIMINGS } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { C, PALETTE_RGB, RAMP } from '../src/render/palette'
import { drawPulsar, drawStar, giantPulse, pulsarPeriod, setTwinkleStill, twinkleWave } from '../src/render/stars'

const SIZE = 64
const CENTRE = 32
const SAMPLE_STEP_S = 0.02
const SAMPLE_END_S = 8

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

  test('a large star at its crest draws an ice cross, never a white one', () => {
    const id = 11
    const fb = new Framebuffer(SIZE, SIZE)
    drawStar(fb, CENTRE, CENTRE, 4, 1, peakTime(id), id)
    expect(countIndex(fb, C.ice)).toBeGreaterThan(0)
    expect(countIndex(fb, C.white)).toBe(0)
  })

  test('a large star in the trough draws no cross', () => {
    const id = 11
    const fb = new Framebuffer(SIZE, SIZE)
    drawStar(fb, CENTRE, CENTRE, 4, 1, troughTime(id), id)
    expect(countIndex(fb, C.ice)).toBe(0)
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
  test('a burst is white while it grows, then warms to star yellow', () => {
    const cam = new Camera()
    cam.setView(SIZE, SIZE)
    const sx = Math.round(cam.worldToScreenX(0))
    const sy = Math.round(cam.worldToScreenY(0))
    const burst = {
      kind: 'burst' as const,
      x: 0,
      y: 0,
      born: 0,
      duration: EFFECT_TIMINGS.burst,
      radius: 8,
      color: C.white,
    }

    const early = new Framebuffer(SIZE, SIZE)
    const earlyEffects = new Effects()
    earlyEffects.add(burst)
    earlyEffects.draw(early, cam, 0.1)
    expect(early.pixels[sy * SIZE + sx]).toBe(C.white)

    const late = new Framebuffer(SIZE, SIZE)
    const lateEffects = new Effects()
    lateEffects.add(burst)
    lateEffects.draw(late, cam, 1.5)
    expect(late.pixels[sy * SIZE + sx]).toBe(C.starYellow)
  })
})

describe('reduced motion pulsars and giants', () => {
  afterEach(() => {
    setTwinkleStill(false)
  })

  test('a still sky holds the giant pulse at 1', () => {
    setTwinkleStill(true)
    for (let k = 0; k < 200; k++) {
      expect(giantPulse(k * 0.37, k + 1)).toBe(1)
    }
  })

  test('a still pulsar holds one angle and never flashes white', () => {
    setTwinkleStill(true)
    const id = 3
    const a = new Framebuffer(SIZE, SIZE)
    const b = new Framebuffer(SIZE, SIZE)
    drawPulsar(a, CENTRE, CENTRE, id, 1.3)
    drawPulsar(b, CENTRE, CENTRE, id, 7.9)
    expect(Array.from(b.pixels)).toEqual(Array.from(a.pixels))
    expect(countIndex(a, C.white)).toBe(0)
  })

  test('a moving pulsar does flash white at some phase, so the control is meaningful', () => {
    setTwinkleStill(false)
    const id = 3
    let flashed = false
    const period = pulsarPeriod(id)
    for (let k = 0; k < 200 && !flashed; k++) {
      const fb = new Framebuffer(SIZE, SIZE)
      drawPulsar(fb, CENTRE, CENTRE, id, (k / 200) * period)
      flashed = countIndex(fb, C.white) > 0
    }
    expect(flashed).toBe(true)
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

  test('a large star core is one flat palette colour, set by its mass', () => {
    const id = 13
    const fb = new Framebuffer(SIZE, SIZE)
    drawStar(fb, CENTRE, CENTRE, 4, 150, troughTime(id), id)
    const seen = new Set<number>()
    for (let i = 0; i < fb.pixels.length; i++) {
      if (fb.pixels[i] !== 0) {
        seen.add(fb.pixels[i])
      }
    }
    expect([...seen]).toEqual([RAMP.star[RAMP.star.length - 1]])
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
