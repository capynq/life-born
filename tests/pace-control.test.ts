import { describe, expect, test } from 'bun:test'
import { PaceControl } from '../src/app/paceControl'
import { VisualClock, DECOR_TURN_S, CARRY_MS, worldSecondsOf } from '../src/app/visualClock'
import { GAME_SIM } from '../src/config'
import { CARRIER_SPEED, DEFAULT_SPEED, MIN_SPEED, SPEED_LADDER, stopOfYears, wireOf, yearsPerSecondOf } from '../src/speedLadder'
import { scaleForYearsPerSecond } from '../src/worker/pace'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'

const ONE_YEAR_A_SECOND = SPEED_LADDER[stopOfYears(1)]
const HUNDRED_KYR = SPEED_LADDER[stopOfYears(100_000)]

function control(pick = DEFAULT_SPEED): { pace: PaceControl; speeds: number[]; scales: number[]; state: { pick: number; hold: number | null } } {
  const speeds: number[] = []
  const scales: number[] = []
  const state = { pick, hold: null as number | null }
  const pace = new PaceControl({
    client: { setSpeed: (value) => speeds.push(value), setPace: (scale) => scales.push(scale) },
    speed: { get speed() { return state.pick } },
    hold: () => state.hold,
  })
  return { pace, speeds, scales, state }
}

describe('the wire rate', () => {
  test('from 0.25x up the speed is the rate and the scale is 1', () => {
    for (const rate of SPEED_LADDER.filter((r) => r >= CARRIER_SPEED)) {
      expect(wireOf(rate)).toEqual({ speed: rate, scale: 1 })
    }
  })

  test('below 0.25x the speed stays at 0.25 and the scale carries the rest', () => {
    for (const rate of SPEED_LADDER.filter((r) => r < CARRIER_SPEED)) {
      const wire = wireOf(rate)
      expect(wire.speed).toBe(CARRIER_SPEED)
      expect(wire.scale).toBeGreaterThan(0)
      expect(wire.scale).toBeLessThan(1)
      expect(wire.speed * wire.scale).toBeCloseTo(rate, 15)
    }
  })

  test('1 yr/s is a stop, the slowest stop is 3 months a second, and both scales are within what the worker accepts', () => {
    expect(yearsPerSecondOf(ONE_YEAR_A_SECOND)).toBeCloseTo(1, 9)
    expect(wireOf(ONE_YEAR_A_SECOND).scale).toBeCloseTo(scaleForYearsPerSecond(1) / CARRIER_SPEED, 12)
    expect(yearsPerSecondOf(MIN_SPEED)).toBeCloseTo(0.25, 9)
    expect(wireOf(MIN_SPEED).scale).toBeCloseTo(scaleForYearsPerSecond(0.25) / CARRIER_SPEED, 12)
    expect(wireOf(MIN_SPEED).scale).toBeGreaterThan(1e-8)
  })
})

describe('pace control', () => {
  test('the default pick sends speed 1 and never a scale', () => {
    const { pace, speeds, scales } = control()
    pace.step(true)
    pace.sync()
    expect(speeds).toEqual([1, 1])
    expect(scales).toEqual([])
    expect(pace.rate).toBe(1)
  })

  test('a decade stop sends the carrier speed and the scale once the universe has banged', () => {
    const { pace, speeds, scales } = control(HUNDRED_KYR)
    pace.sync()
    expect(speeds).toEqual([CARRIER_SPEED])
    expect(scales).toEqual([])
    pace.step(true)
    expect(scales).toEqual([HUNDRED_KYR / CARRIER_SPEED])
    pace.step(true)
    pace.step(true)
    expect(scales.length).toBe(1)
    expect(pace.rate).toBe(HUNDRED_KYR)
  })

  test('going back up to the cosmic stops sends scale 1 again', () => {
    const { pace, state, scales } = control(HUNDRED_KYR)
    pace.step(true)
    state.pick = 16
    pace.sync()
    expect(scales).toEqual([HUNDRED_KYR / CARRIER_SPEED, 1])
  })

  test('paused sends speed 0 and keeps the scale, so resuming does not ease up from the floor', () => {
    const { pace, state, speeds, scales } = control(ONE_YEAR_A_SECOND)
    pace.step(true)
    state.pick = 0
    pace.sync()
    expect(speeds[speeds.length - 1]).toBe(0)
    expect(pace.rate).toBe(0)
    state.pick = ONE_YEAR_A_SECOND
    pace.sync()
    expect(speeds[speeds.length - 1]).toBe(CARRIER_SPEED)
    expect(scales.length).toBe(1)
  })

  test('holding a world, a system or a civ phase is not a thing the pace reads', () => {
    const { pace, scales } = control(DEFAULT_SPEED)
    for (let k = 0; k < 100; k++) {
      pace.step(true)
    }
    expect(scales).toEqual([])
  })

  test('an ask holds at 1 yr/s and the pick returns when it is answered', () => {
    const { pace, state, speeds, scales } = control(16)
    pace.step(true)
    state.hold = ONE_YEAR_A_SECOND
    pace.step(true)
    expect(pace.rate).toBe(ONE_YEAR_A_SECOND)
    expect(speeds[speeds.length - 1]).toBe(CARRIER_SPEED)
    expect(scales[scales.length - 1]).toBeCloseTo(wireOf(ONE_YEAR_A_SECOND).scale, 15)
    state.hold = null
    pace.step(true)
    expect(pace.rate).toBe(16)
    expect(speeds[speeds.length - 1]).toBe(16)
    expect(scales[scales.length - 1]).toBe(1)
  })

  test('a hold above the pick changes nothing', () => {
    const { pace, state } = control(HUNDRED_KYR)
    pace.step(true)
    state.hold = 1
    pace.step(true)
    expect(pace.rate).toBe(HUNDRED_KYR)
  })
})

describe('visual clock', () => {
  const frame = (worldYear: number, paceScale: number, speed = 1, epochTime = 5) => ({ epochTime, worldYear, paceScale, speed })

  test('at the cosmic rung it passes the played epoch time through untouched', () => {
    const clock = new VisualClock()
    for (let k = 0; k < 50; k++) {
      expect(clock.step(frame(123, 1), 5 + k * 0.01, k * 16)).toBe(5 + k * 0.01)
    }
    expect(clock.spin).toBe(0)
    expect(worldSecondsOf(frame(123, 1))).toBe(5)
  })

  test('below it the orbit time is the world-year in game seconds', () => {
    const clock = new VisualClock()
    clock.step(frame(0, 1), 9, 0)
    const world = 5e6
    let last = 0
    for (let k = 0; k < 600; k++) {
      last = clock.step(frame(world, scaleForYearsPerSecond(1), 0), 9, 16 + k * 16)
    }
    expect(last).toBeCloseTo(world / YEARS_PER_GAME_SECOND, 6)
    expect(worldSecondsOf(frame(world, scaleForYearsPerSecond(1)))).toBeCloseTo(world / YEARS_PER_GAME_SECOND, 9)
  })

  test('when the rung changes the visual clock does not jump, and the lag decays', () => {
    const clock = new VisualClock()
    const played = 40
    const before = clock.step(frame(0, 1), played, 0)
    const worldGameS = 40.5
    const first = clock.step(frame(worldGameS * YEARS_PER_GAME_SECOND, 0.5, 0), played, 16)
    expect(first).toBeCloseTo(before, 6)
    let at = 16
    let value = first
    for (; at < 16 + 12 * CARRY_MS; at += 16) {
      value = clock.step(frame(worldGameS * YEARS_PER_GAME_SECOND, 0.5, 0), played, at)
    }
    expect(value).toBeCloseTo(worldGameS, 3)
  })

  test('the decorative spin turns at about one turn a minute at the slowest rung, fades in, and holds when paused or still', () => {
    const clock = new VisualClock()
    clock.step(frame(1, 1e-7), 0, 0)
    for (let k = 1; k <= 600; k++) {
      clock.step(frame(1, 1e-7), 0, k * 100)
    }
    const turns = clock.spin / (Math.PI * 2)
    expect(turns).toBeGreaterThan(0.9 * (60 / DECOR_TURN_S) * 0.99 - 0.1)
    expect(turns).toBeLessThan(1.01 * (60 / DECOR_TURN_S))
    const held = clock.spin
    clock.step(frame(1, 1e-7, 0), 0, 70000)
    clock.step(frame(1, 1e-7, 1), 0, 70100, true)
    expect(clock.spin).toBe(held)
    const eased = new VisualClock()
    eased.step(frame(1, 0.99), 0, 0)
    eased.step(frame(1, 0.99), 0, 100)
    expect(eased.spin).toBeLessThan(clock.spin / 1000)
  })

  test('a cut makes the next change into the slow rungs land on the world clock with no carry, once and only soon after it', () => {
    const world = 40 * YEARS_PER_GAME_SECOND
    const carried = new VisualClock()
    carried.step(frame(world, 1), 39, 0)
    expect(carried.step(frame(world, 1e-7), 39, 16)).toBeCloseTo(39, 6)
    const cut = new VisualClock()
    cut.step(frame(world, 1), 39, 0)
    cut.cut(10)
    expect(cut.step(frame(world, 1e-7, 0), 39, 26)).toBeCloseTo(40, 9)
    cut.step(frame(world, 1, 0), 39, 40)
    cut.step(frame(world, 1, 0), 39, 5000)
    expect(cut.step(frame(world, 1e-7, 0), 39, 5016)).toBeLessThan(39.95)
    const late = new VisualClock()
    late.step(frame(world, 1), 39, 0)
    late.cut(0)
    expect(late.step(frame(world, 1e-7), 39, 2000)).toBeLessThan(39.5)
  })

  test('between two steps it runs on at the commanded rate, never past one step, and holds while paused', () => {
    const clock = new VisualClock()
    const world = 40 * YEARS_PER_GAME_SECOND
    const rate = 0.036
    const at = (k: number, speed = 1) => clock.step(frame(world, rate, speed), 9, k * 16)
    const start = at(0)
    for (let k = 1; k < 30; k++) {
      at(k)
    }
    expect(at(30)).toBeCloseTo(start + rate * 0.48, 6)
    for (let k = 31; k < 700; k++) {
      at(k)
    }
    expect(at(700)).toBeCloseTo(start + GAME_SIM.dt, 6)
    const held = at(701, 0)
    expect(at(1000, 0)).toBe(held)
    const next = clock.step(frame(world + GAME_SIM.dt * YEARS_PER_GAME_SECOND, rate, 1), 9, 1001 * 16)
    expect(next).toBeGreaterThanOrEqual(held - 1e-6)
  })

  test('at a stop with scale 1 nothing runs on', () => {
    const clock = new VisualClock()
    const first = clock.step(frame(1, 1, 64), 7, 0)
    expect(first).toBe(7)
    expect(clock.step(frame(1, 1, 64), 7, 500)).toBe(7)
  })
})

