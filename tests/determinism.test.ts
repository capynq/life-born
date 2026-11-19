import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import { runProfile } from '../src/bench/profileRun'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost } from '../src/worker/simHost'

const SEED = 2
const BANG_SEED = 1
const STEPS = 1500
const BANG_AFTER = 3000
const BANG_STEPS = [0, 37, 500] as const
const BANG = { type: 'bang' } as const

function hostFor(threads: number, clock?: () => number, budgetMs?: number, seed = SEED): SimHost {
  return new SimHost({ seed, threads, clock, budgetMs, cosmos: false })
}

function hashAfterFrames(k: number): string {
  const host = hostFor(0)
  host.handle({ type: 'command', command: BANG })
  const { region } = host
  while (region.steps < STEPS) {
    region.step()
    if (k > 0 && region.steps % k === 0) {
      host.snapshot()
    }
  }
  return bodyStateHash(region.bodies)
}

function hashAfterBangAt(bangStep: number, after: number): string {
  const host = hostFor(0, undefined, undefined, BANG_SEED)
  const { region } = host
  const total = bangStep + after
  while (region.steps < total) {
    if (region.steps === bangStep) {
      host.handle({ type: 'command', command: BANG })
    }
    region.step()
  }
  return bodyStateHash(region.bodies)
}

function checkpointsOfFreeRun(speed: number, budgetMs: number, checkpoints: readonly number[]): Map<number, string> {
  let fake = 0
  const host = hostFor(0, () => (fake += 1), budgetMs)
  host.handle({ type: 'command', command: BANG })
  host.speed = speed
  const { region } = host
  const wanted = new Set(checkpoints)
  const found = new Map<number, string>()
  const last = Math.max(...checkpoints)
  const stepOnce = region.step.bind(region)
  region.step = (): void => {
    stepOnce()
    if (wanted.has(region.steps)) {
      found.set(region.steps, bodyStateHash(region.bodies))
    }
  }
  const frameMs = 1000 / 60
  let guard = 0
  while (region.steps < last && guard++ < 1e6) {
    host.advance(frameMs)
  }
  return found
}

describe('frame cadence', () => {
  test('snapshot cadence does not change the simulated state', () => {
    const hashes = [1, 7, 64, 0].map((k) => hashAfterFrames(k))
    expect(new Set(hashes).size).toBe(1)
  }, 60_000)
})

describe('bang timing', () => {
  test('the universe a bang creates does not depend on how long the singularity idled', () => {
    const hashes = BANG_STEPS.map((bangStep) => hashAfterBangAt(bangStep, BANG_AFTER))
    expect(hashes[1]).toBe(hashes[0])
    expect(hashes[2]).toBe(hashes[0])
  }, 120_000)
})

describe('steps per tick', () => {
  test('speed and per-advance budget do not change the state at a given step count', () => {
    const checkpoints = [500, 1000, 1500]
    const runs = [
      checkpointsOfFreeRun(1, 13, checkpoints),
      checkpointsOfFreeRun(8, 13, checkpoints),
      checkpointsOfFreeRun(64, 13, checkpoints),
      checkpointsOfFreeRun(64, Infinity, checkpoints),
    ]
    for (const step of checkpoints) {
      const seen = new Set(runs.map((run) => run.get(step)))
      expect(seen.size).toBe(1)
      expect(seen.has(undefined)).toBe(false)
    }
  }, 60_000)
})

describe('profile path and worker path', () => {
  test('runProfile and SimHost produce the same state for the same seed and bang step', () => {
    const profile = runProfile({ seed: SEED, duration: 60, runtime: 'test', checkpointS: 30, threads: 0, cosmos: false })
    const host = hostFor(0)
    host.handle({ type: 'command', command: BANG })
    const { region } = host
    const hashes = new Map<number, string>()
    const window = Math.round(30 / GAME_SIM.dt)
    expect(profile.checkpoints.length).toBe(2)
    profile.checkpoints.forEach((cp, i) => {
      const at = (i + 1) * window
      while (region.steps < at) {
        region.step()
      }
      hashes.set(at, bodyStateHash(region.bodies))
      expect(hashes.get(at)).toBe(cp.hash)
    })
  }, 60_000)
})
