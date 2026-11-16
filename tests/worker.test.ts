import { describe, expect, test } from 'bun:test'
import { COSMIC, GAME_SIM } from '../src/config'
import { SimHost } from '../src/worker/simHost'
import { frameTransferables, type FrameData } from '../src/worker/protocol'
import type { SimEvent } from '../src/engine/events'

const FRAME_MS = 1000 / 60
const STEP_MS = 1000 * GAME_SIM.dt
const TOTAL_BODIES = COSMIC.dmCount + 400
const TOTAL_MASS = COSMIC.dmCount * COSMIC.dmMass + 400 * COSMIC.gasMass

describe('SimHost', () => {
  test('one step-length of real time at speed 1 performs exactly one step', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 1
    const { frame } = host.tick(STEP_MS)
    expect(frame.steps).toBe(1)
    expect(host.region.steps).toBe(1)
    expect(frame.epoch).toBe('singularity')
    expect(frame.count).toBe(0)
  })

  test('speed 4 for 100 ms performs 4 * 0.1 / dt steps', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity, maxStepsPerTick: 64 })
    host.speed = 4
    const before = host.region.steps
    host.tick(100)
    expect(host.region.steps - before).toBe(Math.round(0.4 / GAME_SIM.dt))
  })

  test('budget caps steps per tick and effectiveSpeed reflects the cap', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity, maxStepsPerTick: 8 })
    host.speed = 8
    const first = host.tick(1000)
    expect(first.stats.stepsThisTick).toBe(8)
    expect(first.frame.steps).toBe(8)
    expect(Math.abs(first.frame.effectiveSpeed - 8 * GAME_SIM.dt)).toBeLessThan(1e-9)

    const second = host.tick(0)
    expect(second.stats.stepsThisTick).toBeLessThanOrEqual(8)
    expect(second.stats.stepsThisTick).toBe(0)
    expect(second.frame.effectiveSpeed).toBe(0)
  })

  test('paused host performs no steps', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 0
    const { frame, stats } = host.tick(500)
    expect(stats.stepsThisTick).toBe(0)
    expect(host.region.steps).toBe(0)
    expect(frame.effectiveSpeed).toBe(0)
  })

  test('cosmic bang conserves total mass, reaches cosmos epoch, emits one bang and one inflationEnd', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 1
    host.handle({ type: 'command', command: { type: 'bang' } })
    const events: SimEvent[] = []
    let frame: FrameData | null = null
    for (let t = 0; t < 120; t++) {
      const result = host.tick(FRAME_MS)
      events.push(...result.events)
      frame = result.frame
    }
    expect(frame).not.toBeNull()
    const f = frame as FrameData
    expect(f.count).toBeGreaterThan(0)
    expect(f.count).toBeLessThanOrEqual(TOTAL_BODIES)
    expect(f.dustCount).toBeLessThanOrEqual(f.count)
    let mass = 0
    for (let i = 0; i < f.count; i++) {
      mass += f.mass[i]
    }
    expect(Math.abs(mass - TOTAL_MASS)).toBeLessThanOrEqual(1e-3)
    expect(frame?.epoch).toBe('cosmos')
    expect(events.filter((e) => e.type === 'bang')).toHaveLength(1)
    expect(events.filter((e) => e.type === 'inflationEnd')).toHaveLength(1)
  })

  test('frame contents match the region bodies', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 1
    host.handle({ type: 'command', command: { type: 'bang' } })
    let frame: FrameData | null = null
    for (let t = 0; t < 120; t++) {
      frame = host.tick(FRAME_MS).frame
    }
    const { bodies } = host.region
    expect(frame).not.toBeNull()
    const f = frame as FrameData
    for (let i = 0; i < f.count; i++) {
      expect(f.id[i]).toBe(bodies.id[i])
      expect(f.kind[i]).toBe(bodies.kind[i])
      expect(f.x[i]).toBe(bodies.x[i])
      expect(f.y[i]).toBe(bodies.y[i])
      expect(Math.abs(f.vx[i] - bodies.vx[i])).toBeLessThanOrEqual(1e-4 * Math.abs(bodies.vx[i]))
      expect(Math.abs(f.vy[i] - bodies.vy[i])).toBeLessThanOrEqual(1e-4 * Math.abs(bodies.vy[i]))
      expect(Math.abs(f.radius[i] - bodies.radius[i])).toBeLessThanOrEqual(1e-4 * Math.abs(bodies.radius[i]))
      expect(Math.abs(f.mass[i] - bodies.mass[i])).toBeLessThanOrEqual(1e-4 * Math.abs(bodies.mass[i]))
    }
  })

  test('recycled frame is reused when capacity suffices', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 1
    host.handle({ type: 'command', command: { type: 'bang' } })
    let f: FrameData | null = null
    for (let t = 0; t < 10; t++) {
      f = host.tick(FRAME_MS).frame
    }
    expect(f).not.toBeNull()
    const recycled = f as FrameData
    host.handle({ type: 'recycle', frame: recycled })
    const next = host.tick(FRAME_MS).frame
    expect(next).toBe(recycled)
  })

  test('frameTransferables returns one distinct buffer per typed array', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    const { frame } = host.tick(FRAME_MS)
    const buffers = frameTransferables(frame)
    expect(buffers).toHaveLength(8)
    expect(new Set(buffers).size).toBe(8)
  })

  test('two hosts with the same seed and commands stay identical', () => {
    const run = (): FrameData => {
      const host = new SimHost({ seed: 7, budgetMs: Infinity })
      host.speed = 1
      let frame: FrameData | null = null
      for (let t = 0; t < 200; t++) {
        if (t === 3) {
          host.handle({ type: 'command', command: { type: 'bang' } })
        }
        frame = host.tick(FRAME_MS).frame
      }
      return frame as FrameData
    }
    const a = run()
    const b = run()
    expect(a.count).toBe(b.count)
    expect(Array.from(a.x.subarray(0, a.count))).toEqual(Array.from(b.x.subarray(0, b.count)))
    expect(Array.from(a.y.subarray(0, a.count))).toEqual(Array.from(b.y.subarray(0, b.count)))
  })
})

describe('SimHost configuration', () => {
  test('uses the shared simulation config', () => {
    const host = new SimHost({ seed: 1 })
    expect(host.region.config.dt).toBe(GAME_SIM.dt)
  })
})
