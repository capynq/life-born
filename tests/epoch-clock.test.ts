import { describe, expect, test } from 'bun:test'
import { FrameClock, type FrameSource } from '../src/render/frameClock'
import { Kind } from '../src/sim/bodies'
import { displayOffset } from '../src/systems/display'
import { DRAW_SCALE, drawnOffsetInto } from '../src/systems/drawn'
import { systemOfStar } from '../src/systems/seed'
import type { Offset } from '../src/systems/types'
import { SimHost } from '../src/worker/simHost'

const SEED = 2
const IDLE_STEPS = 1500
const AFTER_BANG_STEPS = 1500

function phaseOf(o: Offset): number {
  return Math.atan2(o.dy, o.dx)
}

function phaseGap(a: number, b: number): number {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
}

function bangedFrame(): { frame: FrameSource; epochTime: number; time: number; starId: number } {
  const host = new SimHost({ seed: SEED, threads: 0 })
  const { region } = host
  while (region.steps < IDLE_STEPS) {
    region.step()
  }
  host.handle({ type: 'command', command: { type: 'bang' } })
  const stepsAtBang = region.steps
  while (region.steps < stepsAtBang + AFTER_BANG_STEPS) {
    region.step()
  }
  const { frame } = host.snapshot()
  const at = Array.from({ length: frame.count }, (_, i) => i).find((i) => frame.kind[i] === Kind.Star && systemOfStar(SEED, frame.id[i]).planets.length > 0)
  if (at === undefined) {
    throw new Error('expected a star with planets after the bang')
  }
  expect(frame.epochTime).toBe(region.epochTime())
  return { frame, epochTime: region.epochTime(), time: region.time, starId: frame.id[at] }
}

describe('epoch clock carried in frames', () => {
  test('frames count from the bang while the absolute time includes idle time', () => {
    const { frame, time, epochTime } = bangedFrame()
    expect(frame.time).toBe(time)
    expect(frame.time - frame.epochTime).toBeGreaterThan(1)
    expect(epochTime).toBeLessThan(time)
  }, 60_000)

  test('page-side planet phase matches the worker-side phase at the same step', () => {
    const { frame, starId } = bangedFrame()
    const clock = new FrameClock()
    clock.push(frame)
    const sample = clock.sample(0)
    expect(sample).not.toBeNull()
    if (sample === null) {
      return
    }
    expect(sample.epochTime).toBe(frame.epochTime)
    const planets = systemOfStar(SEED, starId).planets
    expect(planets.length).toBeGreaterThan(0)
    for (const p of planets) {
      const worker = displayOffset(p.x, p.e, p.omega, p.m0, p.period, frame.epochTime)
      const page = drawnOffsetInto({ dx: 0, dy: 0 }, p.x, p.e, p.omega, p.m0, p.period, sample.epochTime)
      expect(phaseGap(phaseOf(page), phaseOf(worker))).toBeLessThan(1e-12)
      expect(Math.hypot(page.dx, page.dy)).toBeCloseTo(DRAW_SCALE * Math.hypot(worker.dx, worker.dy), 9)
    }
  }, 60_000)

  test('absolute time would put the planets somewhere else than the worker does', () => {
    const { frame, starId } = bangedFrame()
    const planets = systemOfStar(SEED, starId).planets
    const drifted = planets.some((p) => {
      const worker = displayOffset(p.x, p.e, p.omega, p.m0, p.period, frame.epochTime)
      const absolute = drawnOffsetInto({ dx: 0, dy: 0 }, p.x, p.e, p.omega, p.m0, p.period, frame.time)
      return phaseGap(phaseOf(absolute), phaseOf(worker)) > 1e-6
    })
    expect(drifted).toBe(true)
  }, 60_000)

  test('the clock interpolates epoch time with the same fraction as the playhead', () => {
    const ids = new Uint32Array([1])
    const xs = new Float64Array([0])
    const ys = new Float64Array([0])
    const early: FrameSource = { time: 10, epochTime: 4, effectiveSpeed: 1, count: 1, id: ids, x: xs, y: ys }
    const late: FrameSource = { time: 20, epochTime: 14, effectiveSpeed: 1, count: 1, id: ids, x: xs, y: ys }
    const clock = new FrameClock()
    clock.push(early)
    clock.push(late)
    const sample = clock.sample(0)
    expect(sample).not.toBeNull()
    if (sample === null) {
      return
    }
    expect(sample.time - sample.epochTime).toBeCloseTo(6, 9)
  })
})
