import { describe, expect, test } from 'bun:test'
import { stepOfYear, yearOfStep } from '../src/engine/civClock'
import { actsDigestOf, actsOf, findCradle } from '../src/features/acts'
import { lifeDigestOf } from '../src/features/life'
import { bodyStateHash } from '../src/sim/stateHash'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { SimHost } from '../src/worker/simHost'
import { Tempo } from '../src/worker/tempo'
import { REST_FRAME_HZ, REST_SAVE_YEARS, RUN_FRAME_HZ, RUN_SLICE_MS } from '../src/worker/tempo.constants'
import { startTickLoop } from '../src/worker/tickLoop'
import { FIXTURE_600, openSave } from './helpers/civSim'

/* The page's tempo (Story): a ship's clock that runs no physics while the pilot is about, and a run that stops on its year. Pacing only: the state is that of a world run there by the speed ladder. */

const TIMEOUT = 300_000
const FRAME_MS = 1000 / 60
const MYR = 1e6

function open(options: Parameters<typeof openSave>[1] = {}): SimHost {
  const host = openSave(FIXTURE_600, options)
  host.handle({ type: 'setSpeed', speed: 1 })
  return host
}

const yearOf = (host: SimHost): number => host.snapshot(0).frame.worldYear

/* Frames of wall time until the run holds. */
function runTo(host: SimHost, year: number, yearsPerSecond?: number): number {
  host.handle({ type: 'runTo', year, yearsPerSecond })
  let ticks = 0
  while (!host.tempo.holding) {
    host.advance(FRAME_MS, Infinity)
    ticks++
    if (ticks > 100_000) {
      throw new Error('the run never arrived')
    }
  }
  return ticks
}

function idle(host: SimHost, seconds: number): number {
  let busy = 0
  for (let k = 0; k < seconds * 60; k++) {
    busy += host.advance(FRAME_MS, Infinity) ? 1 : 0
  }
  return busy
}

const digests = (host: SimHost): string[] => [bodyStateHash(host.region.bodies), lifeDigestOf(host.region), actsDigestOf(host.region)]

describe('the ship at rest', () => {
  test(
    'a minute passes with no physics step, a few years and a few frames a second',
    () => {
      const host = open()
      host.handle({ type: 'rest', on: true })
      const steps = host.region.steps
      const from = yearOf(host)
      idle(host, 60)
      expect(host.region.steps).toBeLessThanOrEqual(steps + 1)
      expect(yearOf(host) - from).toBeGreaterThan(0)
      expect(yearOf(host) - from).toBeLessThanOrEqual(61)
      expect(host.tempo.frameHz(60)).toBe(REST_FRAME_HZ)
      host.handle({ type: 'rest', on: false })
      expect(host.tempo.frameHz(60)).toBe(60)
    },
    TIMEOUT,
  )
})

describe('a run to a year', () => {
  test(
    'stops on the year, holds there, applies the act on the way and can be called off',
    () => {
      const host = open()
      const cradle = findCradle(host.snapshot(0).frame, host.region.seed)!
      host.handle({ type: 'rest', on: true })
      const target = yearOf(host) + 20 * MYR
      host.handle({ type: 'command', command: { type: 'act', kind: 'seed', sysId: cradle.sysId, slot: cradle.wet, cell: 0, strength: 1 } })
      expect(actsOf(host.region)).toBeUndefined()
      runTo(host, target)
      expect(yearOf(host)).toBe(Math.floor(target))
      expect(actsOf(host.region)!.rows[0].took).toBe(true)
      const frame = host.snapshot(0).frame
      expect([frame.runTo, frame.runFrom < frame.runTo]).toEqual([Math.floor(target), true])
      expect(host.tempo.frameHz(60)).toBe(REST_FRAME_HZ)
      const steps = host.region.steps
      expect(idle(host, 2)).toBe(0)
      expect([host.region.steps, yearOf(host)]).toEqual([steps, Math.floor(target)])
      host.handle({ type: 'rest', on: true })
      expect(host.snapshot(0).frame.runTo).toBe(-1)

      host.handle({ type: 'runTo', year: target + 100 * MYR, yearsPerSecond: 10 * MYR })
      expect(host.tempo.frameHz(60)).toBe(RUN_FRAME_HZ)
      idle(host, 1)
      expect(Math.abs(yearOf(host) - target - 10 * MYR)).toBeLessThan(MYR)
      host.handle({ type: 'runTo', year: null })
      const after = yearOf(host)
      idle(host, 1)
      expect(yearOf(host) - after).toBeLessThanOrEqual(2)
    },
    TIMEOUT,
  )

  test(
    'two sleeps end where one of their sum does, and a pause stops it',
    () => {
      const once = open()
      const twice = open()
      const from = yearOf(once)
      for (const host of [once, twice]) {
        const cradle = findCradle(host.snapshot(0).frame, host.region.seed)!
        host.handle({ type: 'command', command: { type: 'act', kind: 'seed', sysId: cradle.sysId, slot: cradle.wet, cell: 0, strength: 1 } })
      }
      runTo(once, from + 40 * MYR)
      runTo(twice, from + 20 * MYR)
      twice.handle({ type: 'setSpeed', speed: 0 })
      twice.handle({ type: 'runTo', year: from + 40 * MYR })
      expect(idle(twice, 1)).toBe(0)
      expect(yearOf(twice)).toBe(Math.floor(from + 20 * MYR))
      twice.handle({ type: 'setSpeed', speed: 1 })
      runTo(twice, from + 40 * MYR)
      expect([yearOf(twice), twice.region.steps]).toEqual([yearOf(once), once.region.steps])
      expect(digests(twice)).toEqual(digests(once))
    },
    TIMEOUT,
  )
})

describe('the edges of a tempo', () => {
  test(
    'a run ends on the same step however the slices fall',
    () => {
      const ends = [Infinity, 2, 5, 11].map((budget) => {
        let now = 0
        const host = open({ clock: () => now++ })
        const to = yearOfStep(stepOfYear(yearOf(host)) + 40)
        host.handle({ type: 'runTo', year: to })
        while (!host.tempo.holding) {
          host.advance(FRAME_MS, budget)
        }
        expect(yearOf(host)).toBe(to)
        return [host.region.steps, bodyStateHash(host.region.bodies), lifeDigestOf(host.region)]
      })
      expect(ends.slice(1)).toEqual([ends[0], ends[0], ends[0]])
    },
    TIMEOUT,
  )

  test(
    'saying the same tempo again, every frame, changes nothing',
    () => {
      const host = open()
      const said = (message: Parameters<SimHost['handle']>[0]): number => {
        const from = yearOf(host)
        for (let k = 0; k < 180; k++) {
          host.handle(message)
          host.advance(FRAME_MS, Infinity)
        }
        return yearOf(host) - from
      }
      expect(said({ type: 'rest', on: true })).toBeGreaterThanOrEqual(2)
      expect(said({ type: 'runTo', year: yearOf(host) + MYR, yearsPerSecond: 1 })).toBeGreaterThanOrEqual(2)
    },
    TIMEOUT,
  )

  test(
    'a change of tempo drops the steps the old one still owed',
    () => {
      let now = 0
      const host = open({ clock: () => now++ })
      host.handle({ type: 'setSpeed', speed: 1000 })
      for (let k = 0; k < 4; k++) {
        host.advance(FRAME_MS, 2)
      }
      const steps = host.region.steps
      host.handle({ type: 'rest', on: true })
      host.advance(FRAME_MS, Infinity)
      expect(host.region.steps - steps).toBeLessThanOrEqual(1)
    },
    TIMEOUT,
  )

  test(
    'at rest an act is saved at once, a failed save is tried again and years alone are saved seldom',
    () => {
      const host = open()
      const every = 1000
      host.handle({ type: 'autosave', ms: every })
      host.handle({ type: 'rest', on: true })
      idle(host, 2)
      host.takeSave(0)
      idle(host, 5)
      expect(host.wantsSave(2 * every)).toBe(false)
      host.handle({ type: 'command', command: { type: 'act', kind: 'seed', sysId: 999_999, slot: 0, cell: 0, strength: 1 } })
      idle(host, 2)
      expect(host.wantsSave(3 * every)).toBe(true)
      host.takeSave(3 * every)
      host.saveFailed(3 * every)
      expect(host.wantsSave(5 * every)).toBe(true)
      host.takeSave(5 * every)
      const saved = yearOf(host)
      while (yearOf(host) - saved < REST_SAVE_YEARS) {
        host.advance(60 * FRAME_MS, Infinity)
      }
      expect(host.wantsSave(9 * every)).toBe(true)
    },
    TIMEOUT,
  )

  test(
    'a run stops on a year before the world clock has started',
    () => {
      const host = new SimHost({ seed: 1, threads: 0, disable: ['civs'] })
      host.handle({ type: 'command', command: { type: 'bang' } })
      host.handle({ type: 'setSpeed', speed: 1 })
      const target = 10 * MYR
      host.handle({ type: 'runTo', year: target })
      while (!host.tempo.holding) {
        host.advance(FRAME_MS, Infinity)
      }
      const oneStep = host.region.config.dt * YEARS_PER_GAME_SECOND
      expect(yearOf(host)).toBeGreaterThanOrEqual(target)
      expect(yearOf(host)).toBeLessThan(target + oneStep + 1)
    },
    TIMEOUT,
  )

  test('a run takes longer slices than the speed ladder', async () => {
    const slices: number[] = []
    const tempo = new Tempo()
    const fake = {
      speed: 1,
      paceScaleNow: 1,
      tempo,
      anchor: () => undefined,
      advance: (_: number, budget: number) => {
        slices.push(budget)
        return false
      },
      wantsSave: () => false,
      drainNews: () => ({ events: [], records: [] }),
      snapshot: () => ({}),
      msUntilNextStep: () => 1,
    } as unknown as SimHost
    const sliceNow = async (): Promise<number> => {
      const loop = startTickLoop(fake, () => undefined)
      await new Promise((resolve) => setTimeout(resolve, 30))
      loop.stop()
      return slices.at(-1)!
    }
    const ladder = await sliceNow()
    tempo.take({ type: 'runTo', year: 1e9 }, 0)
    expect(await sliceNow()).toBe(RUN_SLICE_MS)
    expect(RUN_SLICE_MS).toBeGreaterThan(ladder)
  })

  test('a run never passes a hold that comes first', () => {
    const tempo = new Tempo()
    expect(tempo.hold(500)).toBe(500)
    expect(tempo.take({ type: 'runTo', year: 100 }, 0)).toBe(true)
    expect([tempo.hold(50), tempo.hold(500)]).toEqual([50, 100])
    expect(tempo.take({ type: 'runTo', year: 100 }, 20)).toBe(false)
    expect(tempo.take({ type: 'runTo', year: null }, 20)).toBe(true)
    expect(tempo.take({ type: 'runTo', year: null }, 20)).toBe(false)
  })

  test('the same year again changes only the rate, and an arrived run stays arrived', () => {
    const tempo = new Tempo()
    const run = { type: 'runTo', year: 100 } as const
    tempo.take(run, 0)
    expect(tempo.take({ ...run, yearsPerSecond: 1e6 }, 20)).toBe(true)
    tempo.note(100, null)
    expect(tempo.holding).toBe(true)
    expect(tempo.take(run, 100)).toBe(false)
    expect(tempo.holding).toBe(true)
  })
})
