import { describe, expect, test } from 'bun:test'
import { deserialize } from 'node:v8'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { restoreView } from '../src/app/resume'
import { Camera } from '../src/render/camera'
import type { BootPlan } from '../src/save/boot'
import type { SaveRecord } from '../src/save/format'
import { BANDS, bandJump, CARRIER_SPEED, DEFAULT_SPEED, DECADE_YEARS_PER_SECOND, MAX_SPEED, MIN_SPEED, MULTIPLIER_STOPS, SPEED_LADDER, STOP_YEARS, snapToRung, stopOfYears, wireOf, yearsPerSecondOf } from '../src/speedLadder'
import { rateShort } from '../src/ui/rateLabel'
import { MIN_SCALE } from '../src/worker/pace'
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
  test('19 stops from 3 months to 250 kyr a second, then today\'s nine multipliers; the old decade stops are all kept', () => {
    expect(SPEED_LADDER.length).toBe(28)
    expect(SPEED_LADDER.length).toBeLessThan(32)
    const slow = SPEED_LADDER.slice(0, 19)
    expect(slow.map((rate) => Number(yearsPerSecondOf(rate).toPrecision(6)))).toEqual([0.25, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000])
    for (const rate of slow) {
      expect(rate).toBeLessThan(0.25)
    }
    expect(SPEED_LADDER.slice(19)).toEqual([...MULTIPLIER_STOPS])
    for (const years of DECADE_YEARS_PER_SECOND) {
      expect(stopOfYears(years)).toBeGreaterThanOrEqual(0)
    }
  })

  test('neighbouring stops differ by 2 to 2.5, and by 2.8 from 250 kyr to the first cosmic stop', () => {
    for (let i = 1; i < SPEED_LADDER.length; i++) {
      const ratio = SPEED_LADDER[i] / SPEED_LADDER[i - 1]
      expect(ratio).toBeGreaterThanOrEqual(2 - 1e-9)
      expect(ratio).toBeLessThanOrEqual(i === 19 ? 2.8 : 2.5 + 1e-9)
    }
  })

  test('every label is short and different', () => {
    const labels = SPEED_LADDER.map(rateShort)
    expect(new Set(labels).size).toBe(labels.length)
    for (const label of labels) {
      expect(label.length).toBeLessThanOrEqual(7)
    }
    expect(STOP_YEARS.length).toBe(SPEED_LADDER.length)
  })

  test('four bands cover the ladder in order, the galaxy band is the nine cosmic stops and holds the default', () => {
    expect(BANDS.map((band) => band.name)).toEqual(['Orbits', 'Peoples', 'Stars', 'Galaxies'])
    let next = 0
    for (const band of BANDS) {
      expect(band.first).toBe(next)
      expect(band.anchor).toBeGreaterThanOrEqual(band.first)
      expect(band.anchor).toBeLessThanOrEqual(band.last)
      next = band.last + 1
    }
    expect(next).toBe(SPEED_LADDER.length)
    const galaxies = BANDS[3]
    expect(SPEED_LADDER.slice(galaxies.first, galaxies.last + 1)).toEqual([...MULTIPLIER_STOPS])
    expect(SPEED_LADDER[galaxies.anchor]).toBe(DEFAULT_SPEED)
    expect(BANDS.map((band) => rateShort(SPEED_LADDER[band.anchor]))).toEqual(['1 yr', '100 yr', '10 kyr', '2.8 Myr'])
  })

  test('a band jump lands on the next band\'s anchor and stays put at either end', () => {
    expect(rateShort(bandJump(1, -1))).toBe('10 kyr')
    expect(rateShort(bandJump(64, -1))).toBe('10 kyr')
    expect(rateShort(bandJump(SPEED_LADDER[0], 1))).toBe('100 yr')
    expect(bandJump(64, 1)).toBe(64)
    expect(bandJump(SPEED_LADDER[0], -1)).toBe(SPEED_LADDER[0])
  })

  test('the slowest stop stays well above the worker\'s scale floor', () => {
    expect(wireOf(MIN_SPEED).scale).toBeGreaterThan(MIN_SCALE * 10)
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

  test('a step or a band jump while held starts from the held rate the dock shows', () => {
    const speed = new SpeedControl(DEFAULT_SPEED)
    let hold: number | null = SPEED_LADDER[stopOfYears(100)]
    speed.attachStepBase(() => hold)
    speed.faster()
    expect(rateShort(speed.speed)).toBe('250 yr')
    hold = null
    speed.setRate(DEFAULT_SPEED)
    hold = SPEED_LADDER[stopOfYears(100)]
    speed.bandSlower()
    expect(rateShort(speed.speed)).toBe('1 yr')
    hold = null
    speed.setRate(DEFAULT_SPEED)
    speed.slower()
    expect(rateShort(speed.speed)).toBe('1.4 Myr')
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
    for (const rate of SPEED_LADDER.slice(0, 19)) {
      expect(resumedWith(rate).speed).toBe(rate)
      expect(resumeSpeed(rate * 1.05)).toBe(rate)
    }
    expect(resumeSpeed(0.01)).toBe(SPEED_LADDER[stopOfYears(25_000)])
  })

  test('the speed url param keeps its meaning as a multiplier and now also reaches the decade stops', () => {
    expect(speedFromSearch('?speed=16')).toBe(16)
    expect(speedFromSearch('?speed=0.25')).toBe(0.25)
    expect(speedFromSearch('?speed=0.01')).toBe(snapToRung(0.01))
    expect(speedFromSearch('?speed=0.036')).toBe(SPEED_LADDER[stopOfYears(100_000)])
  })
})
