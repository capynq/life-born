import { describe, expect, test } from 'bun:test'
import { FATE } from '../src/config'
import { fateMilestones, fateScale } from '../src/features/fate'
import { FateDirector } from '../src/ui/fate'
import type { FateClock } from '../src/ui/fateClock'
import { FinaleController, type FinalePort } from '../src/app/finaleController'
import { FateCountdown, RATE_WINDOW_MS, RateMeter, countdownLine, formatWait, wallSecondsTo } from '../src/app/fateCountdown'
import { CRAWL_RATE, CRAWL_SIM_S, FREEZE_END, finaleEnd } from '../src/app/finaleTiming'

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

interface Run {
  readings: { wall: number; label: string; seconds: number; urgent: boolean }[]
  endWall: number
}

function seconds(text: string): number {
  const found = /about (\d+) (s|min)/.exec(text)
  if (found === null) {
    throw new Error(`unreadable ${text}`)
  }
  return Number(found[1]) * (found[2] === 'min' ? 60 : 1)
}

/* The real finale controller and fate director, driven the way the page drives them: the director's beats and the finale's crawl set the speed, the sim runs at the lower of that speed and what the machine can do, and the rate the countdown sees is the meter's own. */
function runFinale(fate: 'crunch' | 'rip' | 'freeze', from: number, speed: number, power: number, playerSpeed?: { at: number; speed: number }): Run {
  const end = finaleEnd(fate) as number
  const director = new FateDirector(fate)
  const readings: Run['readings'] = []
  let setting = speed
  const port: FinalePort = {
    rate: () => setting,
    setRate: (rate) => {
      setting = rate
    },
    halt: () => {},
    biggestGalaxy: () => null,
    ripFrame: () => null,
    rideTo: () => {},
    setGuide: () => {},
    cancelMotion: () => {},
    following: () => false,
    framingAuto: () => true,
    lastInputAt: () => 0,
  }
  let wall = 0
  const clock = {
    show: (reading: { text: string; urgent: boolean } | null) => {
      if (reading !== null) {
        readings.push({ wall, label: reading.text.replace(/ about .*$/, ''), seconds: seconds(reading.text), urgent: reading.urgent })
      }
    },
  } as unknown as FateClock
  const finale = new FinaleController(fate, port, clock)
  const stones = fateMilestones(fate).filter((m) => m.at > from)
  let t = from
  let step = 0
  while (t < end && step < 200000) {
    const stone = stones[0]
    if (stone !== undefined && t >= stone.at) {
      stones.shift()
      const beat = director.onEvent(stone.kind)
      if (beat.rate !== undefined) {
        setting = beat.rate
      }
    }
    const turnedOver = fate !== 'crunch' || t >= 1800
    const cap = director.onFrame({ hubble: turnedOver ? -1 : 1, scale: fateScale(fate, t) }, setting)
    if (cap?.rate !== undefined) {
      setting = cap.rate
    }
    if (playerSpeed !== undefined && wall >= playerSpeed.at) {
      setting = playerSpeed.speed
    }
    finale.step({ at: wall, realTime: wall / 1000, t, ended: false, veiled: false })
    const noise = 1 + 0.25 * Math.sin(step / 37) * Math.cos(step / 191)
    t += Math.min(setting, power * noise) * 0.1
    wall += 100
    step++
  }
  return { readings, endWall: wall }
}

function expectHonest(run: Run, slack: number): void {
  const banner = run.readings.filter((r) => r.urgent)
  expect(banner.length).toBeGreaterThan(20)
  for (let k = 1; k < run.readings.length; k++) {
    const [a, b] = [run.readings[k - 1], run.readings[k]]
    if (a.urgent === b.urgent && a.label === b.label) {
      expect(b.seconds).toBeLessThanOrEqual(a.seconds)
    }
  }
  for (const r of banner) {
    const next = run.readings.find((o) => o.wall > r.wall && o.label !== r.label)
    const left = ((next?.wall ?? run.endWall) - r.wall) / 1000
    if (r.seconds < 100) {
      expect(Math.abs(r.seconds - left)).toBeLessThanOrEqual(slack)
    }
  }
}

describe('the countdown over a whole finale', () => {
  test('the crunch banner counts down once, through the 4x and the crawl, and ends where it said', () => {
    const run = runFinale('crunch', stone('crunch', 'turnaround') - 5, 64, 13)
    expectHonest(run, 6)
    const first = run.readings.find((r) => r.urgent)
    expect(first?.seconds).toBeGreaterThan(80)
  })

  test('the rip banner counts down once at the finale speed', () => {
    const tear = stone('rip', 'ripGalaxies')
    expectHonest(runFinale('rip', tear - 300, 64, 13), 6)
  })

  test('the freeze banner counts down once at the machine speed', () => {
    expectHonest(runFinale('freeze', FREEZE_END - 700, 64, 13), 6)
  })

  test('a player who slows the sim in the last minute sees the wait go up once, then down', () => {
    const run = runFinale('freeze', FREEZE_END - 600, 64, 13, { at: 41000, speed: 1 })
    const banner = run.readings.filter((r) => r.urgent)
    let rises = 0
    for (let k = 1; k < banner.length; k++) {
      if (banner[k].seconds > banner[k - 1].seconds) {
        rises++
      }
    }
    expect(rises).toBeGreaterThanOrEqual(1)
    expect(rises).toBeLessThanOrEqual(3)
    expect(banner[banner.length - 1].seconds).toBeLessThanOrEqual(3)
  })
})

describe('the countdown below the cosmic rung', () => {
  function run(slow: boolean): string[] {
    const shown: string[] = []
    const port: FinalePort = {
      rate: () => 16,
      setRate: () => {},
      halt: () => {},
      biggestGalaxy: () => null,
      ripFrame: () => null,
      rideTo: () => {},
      setGuide: () => {},
      cancelMotion: () => {},
      following: () => false,
      framingAuto: () => true,
      lastInputAt: () => 0,
    }
    const clock = { show: (reading: { text: string } | null) => reading !== null && shown.push(reading.text) } as unknown as FateClock
    const finale = new FinaleController('freeze', port, clock)
    const t = FREEZE_END - 600
    for (let k = 0; k < 40; k++) {
      finale.step({ at: k * 100, realTime: k / 10, t: t + k * 1e-6, ended: false, veiled: false, slow })
    }
    return shown
  }

  test('on a slow rung the wait is the speed the player chose, not the near-zero rate the clock measures', () => {
    const slow = run(true)
    expect(slow[0]).toBe(`The last light fades in ${formatWait(wallSecondsTo('freeze', FREEZE_END - 600, FREEZE_END, 16))}`)
  })

  test('at the cosmic rung the measured rate still rules', () => {
    const cosmic = run(false)
    expect(cosmic[0]).not.toBe(`The last light fades in ${formatWait(wallSecondsTo('freeze', FREEZE_END - 600, FREEZE_END, 16))}`)
  })
})
