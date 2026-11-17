import { describe, expect, test } from 'bun:test'
import {
  BangFx,
  HOVER_RING_PERIOD,
  IDLE_RING_PERIOD,
  REDUCED_RING_SLOWDOWN,
  SINGULARITY_RING_MAX,
  SINGULARITY_RING_MIN,
  SINGULARITY_TIGHTEN,
  singularityRingLevel,
  singularityRings,
  type SingularityLook,
} from '../src/render/bangFx'

const FRAME_MS = 16
const HOVER_ON_MS = 3000
const HOVER_OFF_MS = 6000
const END_MS = 9000

function run(fx: BangFx, hoverFrom: number, hoverTo: number, endMs: number): SingularityLook[] {
  const looks: SingularityLook[] = []
  for (let t = 0; t <= endMs; t += FRAME_MS) {
    looks.push(fx.singularity(t, t >= hoverFrom && t < hoverTo))
  }
  return looks
}

describe('singularity ring', () => {
  test('ring radius stays continuous across hover on and off', () => {
    const looks = run(new BangFx(false), HOVER_ON_MS, HOVER_OFF_MS, END_MS)
    const perFrameBound =
      (SINGULARITY_RING_MAX - SINGULARITY_RING_MIN) * 3 * (FRAME_MS / 1000 / HOVER_RING_PERIOD) +
      SINGULARITY_RING_MAX * SINGULARITY_TIGHTEN * (1 - Math.exp(-FRAME_MS / 400)) +
      1e-9

    const DITHER_FLOOR = 0.02
    let wraps = 0
    for (let i = 1; i < looks.length; i++) {
      const prev = looks[i - 1]
      const cur = looks[i]
      for (let k = 0; k < cur.rings.length; k++) {
        const jump = Math.abs(cur.rings[k].radius - prev.rings[k].radius)
        if (jump > perFrameBound) {
          wraps++
          expect(prev.rings[k].density).toBeLessThan(DITHER_FLOOR)
          expect(cur.rings[k].density).toBeLessThan(DITHER_FLOOR)
        }
      }
    }
    expect(wraps).toBeGreaterThan(0)
  })

  test('eased hover is monotonic while entering and leaving', () => {
    const looks = run(new BangFx(false), HOVER_ON_MS, HOVER_OFF_MS, END_MS)
    const onFrames = looks.slice(HOVER_ON_MS / FRAME_MS, HOVER_OFF_MS / FRAME_MS)
    const offFrames = looks.slice(HOVER_OFF_MS / FRAME_MS)
    for (let i = 1; i < onFrames.length; i++) {
      expect(onFrames[i].hover).toBeGreaterThanOrEqual(onFrames[i - 1].hover)
      expect(onFrames[i].ringPeriod).toBeLessThanOrEqual(onFrames[i - 1].ringPeriod + 1e-12)
    }
    for (let i = 1; i < offFrames.length; i++) {
      expect(offFrames[i].hover).toBeLessThanOrEqual(offFrames[i - 1].hover)
      expect(offFrames[i].ringPeriod).toBeGreaterThanOrEqual(offFrames[i - 1].ringPeriod - 1e-12)
    }
    expect(onFrames.some((l) => l.hover > 0.05 && l.hover < 0.95)).toBe(true)
    expect(onFrames.at(-1)?.hover ?? 0).toBeGreaterThan(0.99)
    expect(offFrames.at(-1)?.hover ?? 1).toBeLessThan(0.01)
  })

  test('ring level is zero before the radius wraps and follows a soft envelope', () => {
    expect(singularityRingLevel(0)).toBe(0)
    for (let p = 0.9; p < 1; p += 0.005) {
      expect(singularityRingLevel(p)).toBe(0)
    }
    expect(singularityRingLevel(0.3)).toBeCloseTo(1, 9)
    for (let p = 0.2; p < 0.98; p += 0.005) {
      expect(singularityRingLevel(p + 0.005)).toBeLessThanOrEqual(singularityRingLevel(p) + 1e-12)
    }
    expect(singularityRings(0.97, 1, false)[0].density).toBe(0)
    expect(singularityRings(0.97, 1, false)[1].density).toBeGreaterThan(0.5)
  })

  test('reduced motion keeps one slow ring without tightening', () => {
    const fx = new BangFx(true)
    let look: SingularityLook | null = null
    for (let t = 0; t <= 30000; t += FRAME_MS) {
      look = fx.singularity(t, true)
    }
    expect(look?.rings).toHaveLength(1)
    expect(look?.ringPeriod).toBeCloseTo(HOVER_RING_PERIOD * REDUCED_RING_SLOWDOWN, 3)
    expect(IDLE_RING_PERIOD * REDUCED_RING_SLOWDOWN).toBeGreaterThan(HOVER_RING_PERIOD * REDUCED_RING_SLOWDOWN)
    expect(singularityRings(0.4, 1, true)[0].radius).toBeCloseTo(singularityRings(0.4, 0, true)[0].radius, 12)
  })
})
