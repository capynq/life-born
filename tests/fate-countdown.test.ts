import { describe, expect, test } from 'bun:test'
import { FATE } from '../src/config'
import { fateMilestones } from '../src/features/fate'
import { FateCountdown, RATE_WINDOW_MS, RateMeter, countdownLine, formatWait, wallSecondsTo } from '../src/app/fateCountdown'
import { CRAWL_RATE, CRAWL_SIM_S, FREEZE_END } from '../src/app/finaleTiming'

function stone(fate: 'crunch' | 'rip', kind: string): number {
  const found = fateMilestones(fate).find((m) => m.kind === kind)
  if (found === undefined) {
    throw new Error(`missing ${kind}`)
  }
  return found.at
}

describe('formatWait', () => {
  test('under a minute it reads in seconds, rounded to five', () => {
    expect(formatWait(44)).toBe('about 45 s')
    expect(formatWait(1)).toBe('about 5 s')
    expect(formatWait(59)).toBe('about 60 s')
  })

  test('a minute or more reads in whole minutes', () => {
    expect(formatWait(60)).toBe('about 1 min')
    expect(formatWait(12 * 60 + 20)).toBe('about 12 min')
    expect(formatWait(8 * 60 - 20)).toBe('about 8 min')
  })
})

describe('countdownLine', () => {
  test('crunch names the turnaround, then the crunch, then nothing', () => {
    const turn = stone('crunch', 'turnaround')
    const end = stone('crunch', 'crunch')
    expect(countdownLine('crunch', FATE.from + 1, 1, false)).toBe(`Turnaround in ${formatWait(turn - FATE.from - 1)}`)
    expect(countdownLine('crunch', turn + 1, 1, false)).toBe(`The Crunch in ${formatWait(wallSecondsTo('crunch', turn + 1, end, 1))}`)
    expect(countdownLine('crunch', end + 1, 1, false)).toBeNull()
  })

  test('the wall-clock time falls with the effective speed', () => {
    const turn = stone('crunch', 'turnaround')
    const slow = countdownLine('crunch', FATE.from + 1, 1, false)
    const fast = countdownLine('crunch', FATE.from + 1, 64, false)
    expect(slow).toBe(`Turnaround in ${formatWait((turn - FATE.from - 1) / 1)}`)
    expect(fast).toBe(`Turnaround in ${formatWait((turn - FATE.from - 1) / 64)}`)
    expect(fast).not.toBe(slow)
  })

  test('rip names the galaxy tear, then the big rip, then nothing', () => {
    const tear = stone('rip', 'ripGalaxies')
    const end = stone('rip', 'rip')
    expect(countdownLine('rip', FATE.from + 1, 2, false)).toBe(`Space tears apart in ${formatWait((tear - FATE.from - 1) / 2)}`)
    expect(countdownLine('rip', tear + 1, 2, false)).toBe(`The Big Rip in ${formatWait(end - tear - 1)}`)
    expect(countdownLine('rip', end + 1, 2, false)).toBeNull()
  })

  test('freeze counts down to its end, and the default fate has no line', () => {
    expect(countdownLine('freeze', FATE.from + 1, 1, false)).toBe(`The last light fades in ${formatWait(FREEZE_END - FATE.from - 1)}`)
    expect(countdownLine('freeze', FREEZE_END, 1, false)).toBeNull()
    expect(countdownLine('lambda', 1000, 1, false)).toBeNull()
  })

  test('the line is hidden before FATE.from, after the end, without a rate, or once ended', () => {
    expect(countdownLine('crunch', FATE.from - 1, 1, false)).toBeNull()
    expect(countdownLine('crunch', FATE.from + 1, 0, false)).toBeNull()
    expect(countdownLine('crunch', FATE.from + 1, 1, true)).toBeNull()
  })
})

describe('the crunch countdown with the finale slowdowns', () => {
  const end = stone('crunch', 'crunch')

  test('the last stretch counts at the crawl rate, not at the measured speed', () => {
    const crawlStart = end - CRAWL_SIM_S
    expect(wallSecondsTo('crunch', crawlStart, end, 18)).toBeCloseTo(CRAWL_SIM_S / CRAWL_RATE, 6)
    expect(wallSecondsTo('crunch', crawlStart - 10, end, 18)).toBeGreaterThan(CRAWL_SIM_S / CRAWL_RATE)
  })

  test('a fast run that is slowed on the way never reads a longer wait than before', () => {
    const countdown = new FateCountdown()
    let now = 0
    let t = end - 200
    let last = Infinity
    for (let step = 0; step < 4000 && t < end; step++) {
      const slowed = t >= end - CRAWL_SIM_S ? CRAWL_RATE : t >= end - 120 ? 4 : 18
      const measured = step < 30 ? 18 : slowed
      const reading = countdown.read('crunch', t, measured, false, now)
      expect(reading).not.toBeNull()
      const wait = Math.max(0, countdown['deadline'] - now) / 1000
      expect(wait).toBeLessThanOrEqual(last + 1e-6)
      last = wait
      now += 100
      t += slowed * 0.1
    }
  })

  test('the banner reading starts a game-minute out', () => {
    const countdown = new FateCountdown()
    expect(countdown.read('crunch', end - 200, 18, false, 0)?.urgent).toBe(false)
    expect(countdown.read('crunch', end - 50, 18, false, 100)?.urgent).toBe(true)
    expect(countdown.read('crunch', stone('crunch', 'turnaround') - 30, 18, false, 200)?.urgent).toBe(false)
  })
})

describe('RateMeter', () => {
  test('measures sim seconds per wall second over the window', () => {
    const meter = new RateMeter()
    for (let k = 0; k <= 30; k++) {
      meter.observe(k * 100, 60 + k * 10)
    }
    expect(meter.rate()).toBeCloseTo(100, 6)
  })

  test('keeps the last positive rate while the sim is paused', () => {
    const meter = new RateMeter()
    meter.observe(0, 100)
    meter.observe(1000, 110)
    expect(meter.rate()).toBeCloseTo(10, 6)
    for (let k = 2; k < 10; k++) {
      meter.observe(k * 1000, 110)
    }
    expect(meter.rate()).toBeCloseTo(10, 6)
  })

  test('forgets samples older than the window', () => {
    const meter = new RateMeter()
    meter.observe(0, 0)
    meter.observe(1000, 1000)
    meter.observe(RATE_WINDOW_MS + 2000, 1001)
    meter.observe(RATE_WINDOW_MS + 3000, 1002)
    expect(meter.rate()).toBeCloseTo(1, 6)
  })

  test('reads zero before any measurement', () => {
    expect(new RateMeter().rate()).toBe(0)
  })
})
