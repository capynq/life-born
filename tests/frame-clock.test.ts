import { describe, expect, test } from 'bun:test'
import { FrameClock, KEY_COUNT, type FrameSource } from '../src/render/frameClock'
import { RUNG_SCALE } from '../src/worker/pace'

const STEP = 1 / 30

function frame(time: number, x: number, rate: number, paceScale?: number): FrameSource {
  return {
    time,
    epochTime: time,
    effectiveSpeed: rate,
    paceScale,
    count: 1,
    id: new Uint32Array([1]),
    x: new Float64Array([x]),
    y: new Float64Array([0]),
  }
}

interface Walk {
  xs: number[]
  stalls: number
}

/* Frames at 60 Hz, one sim step each `stepEveryMs` of wall time, a body moving 1 unit per step. The rate the clock is told is what the worker sends: a speed smoothed over one second, jumping at each step and decaying between steps. Returns what the clock shows at every frame after the first steps. */
function walk(stepEveryMs: number, paceScale: number | undefined, wallMs: number): Walk {
  const clock = new FrameClock()
  const mean = (STEP * 1000) / stepEveryMs
  let step = 0
  let nextStepAt = stepEveryMs
  let sawtooth = mean
  const xs: number[] = []
  clock.push(frame(0, 0, sawtooth, paceScale))
  for (let now = 16; now < wallMs; now += 16) {
    sawtooth *= Math.exp(-16 / 1000)
    while (now >= nextStepAt) {
      step++
      nextStepAt += stepEveryMs
      sawtooth += (STEP / stepEveryMs) * 1000 * 0.3 + mean * 0.4
    }
    clock.push(frame(step * STEP, step, sawtooth, paceScale))
    const sample = clock.sample(now)
    if (sample !== null && step > 2) {
      xs.push(sample.x[0])
    }
  }
  let stalls = 0
  for (let k = 1; k < xs.length; k++) {
    if (xs[k] === xs[k - 1]) {
      stalls++
    }
  }
  return { xs, stalls }
}

describe('frame clock with sparse steps', () => {
  test('at the galaxy rung the body glides across each step instead of snapping', () => {
    const { xs } = walk(900, RUNG_SCALE.galaxy, 12000)
    const biggest = Math.max(...xs.slice(1).map((x, k) => Math.abs(x - xs[k])))
    expect(biggest).toBeLessThan(0.05)
    expect(xs[xs.length - 1]).toBeGreaterThan(xs[0] + 5)
    for (let k = 1; k < xs.length; k++) {
      expect(xs[k]).toBeGreaterThanOrEqual(xs[k - 1] - 1e-9)
    }
  })

  test('without the sparse path the same steps jump far faster than a glide', () => {
    const { xs } = walk(900, undefined, 12000)
    const biggest = Math.max(...xs.slice(1).map((x, k) => Math.abs(x - xs[k])))
    expect(biggest).toBeGreaterThan(0.2)
  })

  test('a step every 1.85 s (the galaxy rung at half speed) still glides, whatever the smoothed speed does', () => {
    const { xs } = walk(1850, RUNG_SCALE.galaxy / 2, 24000)
    const biggest = Math.max(...xs.slice(1).map((x, k) => Math.abs(x - xs[k])))
    expect(biggest).toBeLessThan(0.05)
    const plain = walk(1850, undefined, 24000).xs
    expect(Math.max(...plain.slice(1).map((x, k) => Math.abs(x - plain[k])))).toBeGreaterThan(0.1)
    for (let k = 1; k < xs.length; k++) {
      expect(xs[k]).toBeGreaterThanOrEqual(xs[k - 1] - 1e-9)
    }
  })

  test('the glide ends where the steps end: the body is never ahead of the newest step', () => {
    const { xs } = walk(900, RUNG_SCALE.galaxy, 12000)
    expect(Math.max(...xs)).toBeLessThanOrEqual(Math.ceil(12000 / 900))
  })

  test('where steps are further than two seconds apart a step shows at once', () => {
    const { xs } = walk(5000, RUNG_SCALE.system, 40000)
    const jumps = xs.slice(1).filter((x, k) => Math.abs(x - xs[k]) > 0.9)
    expect(jumps.length).toBeGreaterThan(3)
  })

  test('repeated frames of one step keep one key, so the previous step stays to glide from', () => {
    const clock = new FrameClock()
    clock.push(frame(0, 0, 0.03, RUNG_SCALE.galaxy))
    for (let k = 0; k < KEY_COUNT * 3; k++) {
      clock.push(frame(STEP, 1, 0.03, RUNG_SCALE.galaxy))
    }
    clock.sample(0)
    const sample = clock.sample(20)
    expect(sample?.x[0]).toBeLessThan(1)
  })

  test('the cosmic rung is untouched: no paceScale and a scale of 1 give the same samples', () => {
    const plain = walk(900, undefined, 6000)
    const cosmic = walk(900, 1, 6000)
    expect(cosmic.xs).toEqual(plain.xs)
  })
})
