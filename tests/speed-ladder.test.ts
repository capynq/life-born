import { describe, expect, test } from 'bun:test'
import { deserialize } from 'node:v8'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { restoreView } from '../src/app/resume'
import { Camera } from '../src/render/camera'
import type { BootPlan } from '../src/save/boot'
import type { SaveRecord } from '../src/save/format'
import { CARRIER_SPEED, DEFAULT_SPEED, DECADE_YEARS_PER_SECOND, MAX_SPEED, MIN_SPEED, MULTIPLIER_STOPS, SPEED_LADDER, snapToRung, wireOf, yearsPerSecondOf } from '../src/speedLadder'
import { RESUME_SPEED_MAX, SpeedControl, resumeSpeed, speedFromSearch } from '../src/ui/speed'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'

const FIXTURES = ['save-f4c5694.v8.gz', 'save-0d09c47.v8.gz'].map((name) => new URL(`./fixtures/${name}`, import.meta.url).pathname)

function resumedWith(saved: number): SpeedControl {
  const speed = new SpeedControl(DEFAULT_SPEED)
  const record = { page: { view: { x: 0, y: 0, zoom: 1, speed: saved, selectedBody: null, following: false } } } as unknown as SaveRecord
  const plan: BootPlan = { kind: 'resume', record, tolerant: false }
  restoreView(plan, new Camera(), speed, () => undefined)
  return speed
}

describe('the year-rate ladder', () => {
  test('six decade stops from 1 yr/s to 100 kyr/s, then today\'s nine multipliers', () => {
    expect(SPEED_LADDER.length).toBe(15)
    expect(DECADE_YEARS_PER_SECOND).toEqual([1, 10, 100, 1000, 10000, 100000])
    SPEED_LADDER.slice(0, 6).forEach((rate, index) => {
      expect(yearsPerSecondOf(rate)).toBeCloseTo(DECADE_YEARS_PER_SECOND[index], 6)
      expect(rate).toBeLessThan(0.25)
    })
    expect(SPEED_LADDER.slice(6)).toEqual([...MULTIPLIER_STOPS])
  })

  test('the default is today\'s 1x (2.78 Myr/s) and the top is today\'s 64x', () => {
    expect(DEFAULT_SPEED).toBe(1)
    expect(SPEED_LADDER).toContain(DEFAULT_SPEED)
    expect(yearsPerSecondOf(1)).toBe(YEARS_PER_GAME_SECOND)
    expect(YEARS_PER_GAME_SECOND / 1e6).toBeCloseTo(2.78, 2)
    expect(MAX_SPEED).toBe(64)
    expect(MIN_SPEED).toBe(SPEED_LADDER[0])
  })

  test('every stop maps to a worker speed and scale whose product is the stop, scale never below the worker floor', () => {
    for (const rate of SPEED_LADDER) {
      const wire = wireOf(rate)
      expect(wire.speed * wire.scale).toBeCloseTo(rate, 14)
      expect(wire.scale).toBeGreaterThanOrEqual(1e-8)
      expect(wire.scale).toBeLessThanOrEqual(1)
      expect(wire.speed).toBeGreaterThanOrEqual(CARRIER_SPEED)
      expect(wire.speed).toBeLessThanOrEqual(MAX_SPEED)
    }
  })

  test('the cosmic stops reach the worker exactly as before: speed is the old multiplier, scale 1', () => {
    for (const rate of MULTIPLIER_STOPS) {
      expect(wireOf(rate)).toEqual({ speed: rate, scale: 1 })
    }
  })

  test('the stepper walks the whole ladder in both directions', () => {
    const speed = new SpeedControl(MIN_SPEED)
    const up: number[] = [speed.speed]
    while (speed.canFaster) {
      speed.faster()
      up.push(speed.speed)
    }
    expect(up).toEqual([...SPEED_LADDER])
    speed.reset()
    expect(speed.speed).toBe(DEFAULT_SPEED)
  })
})

describe('a saved speed from before the ladder grew', () => {
  test('every old multiplier up to 4x resumes as itself, a faster one at 1x, paused stays paused', () => {
    for (const old of [0.25, 0.5, 1, 2, 4]) {
      expect(resumedWith(old).speed).toBe(old)
    }
    for (const old of [8, 16, 32, 64]) {
      expect(resumedWith(old).speed).toBe(DEFAULT_SPEED)
    }
    expect(resumedWith(0).paused).toBe(true)
    expect(RESUME_SPEED_MAX).toBe(4)
  })

  test('the speed in each old fixture save loads onto a stop', () => {
    for (const path of FIXTURES) {
      const record = deserialize(gunzipSync(readFileSync(path))) as SaveRecord
      const saved = record.page.view.speed
      const resumed = resumeSpeed(saved)
      expect(resumed === 0 || SPEED_LADDER.includes(resumed)).toBe(true)
      expect(resumedWith(saved).speed).toBe(resumed)
    }
  })

  test('a speed saved at a decade stop comes back as that stop, and in-between values snap to a stop', () => {
    for (const rate of SPEED_LADDER.slice(0, 6)) {
      expect(resumedWith(rate).speed).toBe(rate)
      expect(resumeSpeed(rate * 1.05)).toBe(rate)
    }
    expect(resumeSpeed(0.01)).toBe(SPEED_LADDER[4])
  })

  test('the speed URL param keeps its meaning as a multiplier and now also reaches the decade stops', () => {
    expect(speedFromSearch('?speed=16')).toBe(16)
    expect(speedFromSearch('?speed=0.25')).toBe(0.25)
    expect(speedFromSearch('?speed=0.01')).toBe(snapToRung(0.01))
    expect(speedFromSearch('?speed=0.036')).toBe(SPEED_LADDER[5])
  })
})
