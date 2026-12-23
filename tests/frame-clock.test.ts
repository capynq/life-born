import { describe, expect, test } from 'bun:test'
import { FRAME_MS, FrameClock, KEY_COUNT, LAG_FRAMES, type FrameSource } from '../src/render/frameClock'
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

interface Row {
  id: number
  x: number
  stage?: number
}

function rows(time: number, list: Row[], rate: number, period?: number): FrameSource {
  return {
    time,
    epochTime: time,
    effectiveSpeed: rate,
    count: list.length,
    id: Uint32Array.from(list, (b) => b.id),
    x: Float64Array.from(list, (b) => b.x),
    y: Float64Array.from(list, () => 0),
    pairStage: Uint8Array.from(list, (b) => b.stage ?? 0),
    period,
  }
}

/* One frame at each whole time from 0, sampled once with the playhead at `s`. */
function at(s: number, frames: Row[][], period?: number): Map<number, number> {
  const newest = frames.length - 1
  const rate = (newest - s) / ((LAG_FRAMES * FRAME_MS) / 1000)
  const clock = new FrameClock()
  frames.forEach((list, t) => clock.push(rows(t, list, rate, period)))
  const sample = clock.sample(0)!
  expect(sample.time).toBeCloseTo(s, 9)
  expect(sample.count).toBe(frames[newest].length)
  return new Map(frames[newest].map((b, i) => [b.id, sample.x[i]]))
}

const moving = (id: number, t: number): Row => ({ id, x: id * 100 + t * 10 })

describe('frame clock by body id', () => {
  /* The sim swaps the last body into a dead one's row. */
  const dying = (death: number) => [0, 1, 2, 3].map((t) => (t < death ? [1, 2, 3, 4] : [1, 4, 3]).map((id) => moving(id, t)))

  /* Before the first key read, between the two, and after both. */
  test('a grain dying at any point round the playhead leaves every other body on its path', () => {
    for (const death of [1, 2, 3]) {
      const got = at(1.5, dying(death))
      expect(got.get(4)).toBeCloseTo(415, 9)
      expect(got.get(1)).toBeCloseTo(115, 9)
      expect(got.get(3)).toBeCloseTo(315, 9)
      expect(got.has(2)).toBe(false)
    }
  })

  test('a playhead older than every key still finds each body by its id', () => {
    const clock = new FrameClock()
    clock.push(rows(5, [1, 2, 3].map((id) => moving(id, 5)), 1000))
    clock.push(rows(6, [1, 3].map((id) => moving(id, 6)), 1000))
    const sample = clock.sample(0)!
    expect(sample.time).toBeLessThan(5)
    expect(Array.from(sample.x.subarray(0, sample.count))).toEqual([150, 350])
  })

  test('a newborn stands at its birth until the playhead gets there', () => {
    for (const birth of [2, 3]) {
      const got = at(1.5, [0, 1, 2, 3, 4].map((t) => (t < birth ? [1] : [1, 9]).map((id) => moving(id, t))))
      expect(got.get(9)).toBe(900 + birth * 10)
      expect(got.get(1)).toBeCloseTo(115, 9)
    }
  })

  test('a pair that has ended stands at once where the sim set it down', () => {
    for (const end of [2, 3]) {
      const frames = [0, 1, 2, 3, 4].map((t) => [{ id: 1, x: 100 + t * 10 + (t < end ? 0 : 900), stage: t < end ? 1 : 0 }, moving(2, t)])
      for (const s of [0.5, 1.5, end - 0.25]) {
        expect(at(s, frames).get(1)).toBe(100 + end * 10 + 900)
      }
      expect(at(end + 0.5, frames).get(1)).toBeCloseTo(100 + end * 10 + 900 + 5, 9)
      expect(at(1.5, frames).get(2)).toBeCloseTo(215, 9)
    }
  })

  test('any other change of stage leaves a body on its path', () => {
    for (const [before, after] of [[0, 1], [1, 3], [3, 4]]) {
      const got = at(1.5, [0, 1, 2, 3].map((t) => [{ ...moving(1, t), stage: t < 2 ? before : after }]))
      expect(got.get(1)).toBeCloseTo(115, 9)
    }
  })

  test('a body crossing the edge of the box goes the short way, a death beside it or not', () => {
    const frames = [0, 1, 2, 3].map((t) => {
      const crossing = { id: 3, x: (97 + t * 2) % 100 }
      return t < 3 ? [{ id: 1, x: 10 }, { id: 2, x: 20 }, crossing] : [{ id: 1, x: 10 }, crossing]
    })
    const got = at(1.25, frames, 100)
    expect(got.get(3)).toBeCloseTo(99.5, 9)
    expect(at(1.75, frames, 100).get(3)).toBeCloseTo(100.5, 9)
  })
})
