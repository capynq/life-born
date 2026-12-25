import { describe, expect, test, afterAll, beforeAll } from 'bun:test'
import { pinLegacyKnobs } from './legacy-knobs'
import { COSMIC, COSMOS, GAME_SIM } from '../src/config'
import { SimHost, Smoother } from '../src/worker/simHost'
import { Flag, Kind } from '../src/sim/bodies'
import { setFuel } from '../src/features/stellarFuel'
import { frameTransferables, type FrameData } from '../src/worker/protocol'
import type { SimEvent } from '../src/engine/events'

const FRAME_MS = 1000 / 60
const STEP_MS = 1000 * GAME_SIM.dt
const TOTAL_BODIES = COSMOS.dmCount + COSMOS.gasCount
const TOTAL_MASS = COSMOS.dmCount * COSMOS.dmMass + COSMOS.gasCount * COSMIC.gasMass

let unpinLegacy: () => void = () => {}
beforeAll(() => {
  unpinLegacy = pinLegacyKnobs()
})
afterAll(() => {
  unpinLegacy()
})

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
    expect(second.stats.stepsThisTick).toBe(0)
    expect(Math.abs(second.frame.effectiveSpeed - 8 * GAME_SIM.dt)).toBeLessThan(1e-9)
  })

  test('effective speed decays toward zero over zero-step time with a one-second time constant', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity, maxStepsPerTick: 8 })
    host.speed = 8
    const first = host.tick(1000)
    const initial = first.frame.effectiveSpeed
    host.speed = 0
    const decayed = host.tick(1000).frame.effectiveSpeed
    expect(decayed).toBeCloseTo(initial * Math.exp(-1), 9)
  })

  test('step time is a moving average that ignores ticks with no steps', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 1
    expect(host.tick(0).stats.stepMs).toBe(0)
    const stepped = host.tick(STEP_MS * 2)
    expect(stepped.stats.stepsThisTick).toBeGreaterThan(0)
    expect(host.tick(0).stats.stepMs).toBe(stepped.stats.stepMs)
  })

  test('a host with a 13 ms budget runs more steps per tick than one with 10 ms when steps are slow', () => {
    const stepsWithBudget = (budgetMs: number): number => {
      let now = 0
      const host = new SimHost({ seed: 1, budgetMs, maxStepsPerTick: 12, clock: () => now })
      host.speed = 1
      host.region.step = () => {
        now += 4
      }
      return host.tick(1000).stats.stepsThisTick
    }
    expect(stepsWithBudget(13)).toBeGreaterThan(stepsWithBudget(10))
  })

  test('the default budget is 13 ms', () => {
    let now = 0
    const host = new SimHost({ seed: 1, maxStepsPerTick: 12, clock: () => now })
    host.speed = 1
    host.region.step = () => {
      now += 4
    }
    expect(host.tick(1000).stats.stepsThisTick).toBe(4)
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
    expect(buffers).toHaveLength(53)
    expect(new Set(buffers).size).toBe(53)
    expect(buffers).toContain(frame.galaxies.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.lifeRows.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.z.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.sysBarren.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.sysTraits.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.sysHit.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.sysBornAt.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.originMass.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.flags.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.age.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.life.buffer as ArrayBuffer)
    for (const table of [frame.worldRows, frame.worldRegions, frame.worldCountries, frame.worldCities, frame.worldWars, frame.worldLog, frame.worldSnapshots]) {
      expect(buffers).toContain(table.buffer as ArrayBuffer)
    }
  })

  test('frame carries flags, age and life; life is fuel for stars and zero otherwise', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 0
    const { region } = host
    const giant = region.addBody({ kind: Kind.Star, x: 1e6, y: 1e6, mass: 3 })
    const dwarf = region.addBody({ kind: Kind.WhiteDwarf, x: 1e6 + 10, y: 1e6, mass: 0.7 })
    const { bodies } = region
    bodies.flags[bodies.indexOf(giant)] |= Flag.Giant
    setFuel(region, giant, 0.75)
    setFuel(region, dwarf, 0.5)
    const { frame } = host.tick(FRAME_MS)
    const at = (id: number): number => {
      for (let i = 0; i < frame.count; i++) {
        if (frame.id[i] === id) {
          return i
        }
      }
      return -1
    }
    const gi = at(giant)
    const di = at(dwarf)
    expect(gi).toBeGreaterThanOrEqual(0)
    expect(frame.flags[gi] & Flag.Giant).toBe(Flag.Giant)
    expect(frame.flags[di]).toBe(0)
    expect(frame.life[gi]).toBeCloseTo(0.75, 5)
    expect(frame.life[di]).toBe(0)
    expect(frame.age[gi]).toBeCloseTo(bodies.age[bodies.indexOf(giant)], 2)
    expect(frameTransferables(frame)).toHaveLength(53)
  })

  test('recycled frame overwrites stale life values', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 0
    const { region } = host
    const star = region.addBody({ kind: Kind.Star, x: 1e6, y: 1e6, mass: 3 })
    setFuel(region, star, 0.9)
    const first = host.tick(FRAME_MS).frame
    host.handle({ type: 'recycle', frame: first })
    setFuel(region, star, 0.2)
    const second = host.tick(FRAME_MS).frame
    expect(second).toBe(first)
    const i = second.id.subarray(0, second.count).indexOf(star)
    expect(second.life[i]).toBeCloseTo(0.2, 5)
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

describe('speed ladder ticks', () => {
  const TICK_MS = 16
  const TICKS = 60
  const averageSteps = (host: SimHost, realMs: number, ticks: number): number => {
    let total = 0
    for (let i = 0; i < ticks; i++) {
      total += host.tick(realMs).stats.stepsThisTick
    }
    return total / ticks
  }
  const cheapHost = (speed: number): SimHost => {
    const host = new SimHost({ seed: 1, clock: () => 0 })
    host.handle({ type: 'setSpeed', speed })
    return host
  }

  test('speed 20 with cheap steps runs the rate-implied steps per 16 ms tick', () => {
    const expected = (20 * TICK_MS) / 1000 / GAME_SIM.dt
    expect(averageSteps(cheapHost(20), TICK_MS, TICKS)).toBeCloseTo(expected, 0)
  })

  test('with 4 ms steps the budget, not the speed, bounds steps per tick', () => {
    const budgetSteps = (speed: number): number => {
      let now = 0
      const host = new SimHost({ seed: 1, clock: () => now })
      host.handle({ type: 'setSpeed', speed })
      host.region.step = () => {
        now += 4
      }
      return host.tick(1000).stats.stepsThisTick
    }
    expect(budgetSteps(20)).toBe(4)
    expect(budgetSteps(8)).toBe(budgetSteps(20))
  })

  test('a speed above the 64x maximum is clamped to 64', () => {
    const over = new SimHost({ seed: 1, clock: () => 0 })
    over.handle({ type: 'setSpeed', speed: 70 })
    expect(over.speed).toBe(64)
    expect(over.tick(TICK_MS).frame.speed).toBe(64)
    expect(averageSteps(cheapHost(70), TICK_MS, TICKS)).toBe(averageSteps(cheapHost(64), TICK_MS, TICKS))
  })
})

describe('Smoother', () => {
  test('converges toward a constant input and decays by exp(-dt / tau) from a step change', () => {
    const smoother = new Smoother(1000)
    expect(smoother.push(10, 0)).toBe(10)
    let value = 0
    for (let i = 0; i < 2000; i++) {
      value = smoother.push(2, 16)
    }
    expect(value).toBeCloseTo(2, 4)

    const decay = new Smoother(1000)
    decay.push(1, 0)
    expect(decay.push(0, 1000)).toBeCloseTo(Math.exp(-1), 9)
  })
})

describe('SimHost configuration', () => {
  test('uses the shared simulation config', () => {
    const host = new SimHost({ seed: 1 })
    expect(host.region.config.dt).toBe(GAME_SIM.dt)
  })
})

describe('effective speed on a fake wall clock', () => {
  const FRAME_WALL_MS = 1000 / 60
  const fakeHost = (speed: number): SimHost => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity, maxStepsPerTick: 4096 })
    host.handle({ type: 'setSpeed', speed })
    host.region.step = () => {
      host.region.time += GAME_SIM.dt
      host.region.steps += 1
    }
    host.anchor(0)
    return host
  }

  test('effective speed is sim seconds advanced over wall time between posts, idle and yield gaps included', () => {
    const host = fakeHost(64)
    host.advance(4, Infinity)
    host.advance(1.5, Infinity)
    host.advance(3.5, Infinity)
    host.advance(100, Infinity)
    const frame = host.snapshot(109).frame
    const simSeconds = host.region.time
    expect(simSeconds).toBeGreaterThan(0)
    expect(frame.effectiveSpeed).toBeCloseTo(simSeconds / 0.109, 9)
    expect(frame.effectiveSpeed).toBeLessThanOrEqual(64 + 1e-9)
  })

  test('a sustainable 1x run reports about 1 with yields between slices', () => {
    const host = fakeHost(1)
    let last = 0
    let now = 0
    let nextFrame = FRAME_WALL_MS
    let tailSum = 0
    let tailCount = 0
    for (let slice = 0; slice < 20000; slice++) {
      now += 1
      host.advance(now - last, Infinity)
      last = now
      if (now >= nextFrame) {
        const effective = host.snapshot(now).frame.effectiveSpeed
        if (now > 10000) {
          tailSum += effective
          tailCount++
        }
        nextFrame += FRAME_WALL_MS
      }
    }
    expect(Math.abs(host.region.time / (now / 1000) - 1)).toBeLessThan(0.01)
    expect(Math.abs(tailSum / tailCount - 1)).toBeLessThan(0.02)
  })
})
