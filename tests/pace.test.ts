import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import { yearOfStep } from '../src/engine/civClock'
import { bodyStateHash } from '../src/sim/stateHash'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { clampScale, COMMAND_LOG_KEEP, EASE_MAX_MS, EASE_MS_PER_DECADE, MAX_SCALE, MIN_SCALE, PaceEase, RUNG_SCALE } from '../src/worker/pace'
import type { ResumeState, WorkerSave } from '../src/worker/protocol'
import { SimHost } from '../src/worker/simHost'
import { pinLegacyKnobs } from './legacy-knobs'
import { probeCivFeature, probeHash } from './helpers/probeCivFeature'

const SEED = 4
const SETTLE_STEPS = 905
const TICK_MS = 600_000
const WORLD = RUNG_SCALE.world
const STEP_SECONDS = GAME_SIM.dt / WORLD

let unpinLegacy: () => void = () => {}
let base: WorkerSave
beforeAll(() => {
  unpinLegacy = pinLegacyKnobs()
  const host = new SimHost({ seed: SEED, threads: 0, extraFeatures: [probeCivFeature()] })
  host.handle({ type: 'command', command: { type: 'bang' } })
  while (host.region.steps < SETTLE_STEPS) {
    host.region.step()
  }
  base = host.takeSave(0)
}, 120_000)
afterAll(() => {
  unpinLegacy()
})

function resumeState(save: WorkerSave): ResumeState {
  return { snapshot: save.snapshot, host: save.host }
}

function hostFrom(save: WorkerSave): SimHost {
  return new SimHost({ seed: SEED, threads: 0, budgetMs: Infinity, extraFeatures: [probeCivFeature()], resume: resumeState(save) })
}

function slowHost(save: WorkerSave): SimHost {
  const host = hostFrom(save)
  host.speed = 0
  host.handle({ type: 'setPace', scale: WORLD })
  host.tick(EASE_MAX_MS + 1)
  host.speed = 1
  return host
}

function settled(host: SimHost): string {
  host.region.civ!.runTo(Infinity)
  return `${host.region.steps}|${bodyStateHash(host.region.bodies)}|${probeHash(host.region)}`
}

describe('the pace ease', () => {
  test('goes from the old scale to the new one monotonically, in log space', () => {
    const ease = new PaceEase()
    ease.retarget(WORLD)
    let last = ease.scale
    expect(last).toBe(1)
    for (let t = 0; t < 4000; t += 50) {
      ease.advance(50)
      expect(ease.scale).toBeLessThanOrEqual(last)
      last = ease.scale
    }
    expect(last).toBe(WORLD)
    const up = new PaceEase()
    up.retarget(WORLD)
    up.advance(EASE_MAX_MS)
    up.retarget(1)
    last = up.scale
    for (let t = 0; t < 4000; t += 50) {
      up.advance(50)
      expect(up.scale).toBeGreaterThanOrEqual(last)
      last = up.scale
    }
    expect(last).toBe(1)
  })

  test('takes about 0.4 s per decade and never longer than 3 s', () => {
    const one = new PaceEase()
    one.retarget(0.1)
    one.advance(EASE_MS_PER_DECADE - 1)
    expect(one.easing).toBe(true)
    one.advance(2)
    expect(one.easing).toBe(false)
    expect(one.scale).toBeCloseTo(0.1, 12)
    const far = new PaceEase()
    far.retarget(MIN_SCALE)
    far.advance(EASE_MAX_MS - 1)
    expect(far.easing).toBe(true)
    far.advance(2)
    expect(far.easing).toBe(false)
    expect(far.scale).toBe(MIN_SCALE)
  })

  test('a new target mid-ease starts from the current scale, with no jump', () => {
    const ease = new PaceEase()
    ease.retarget(WORLD)
    ease.advance(1000)
    const now = ease.scale
    expect(now).toBeGreaterThan(WORLD)
    expect(now).toBeLessThan(1)
    ease.retarget(1)
    expect(ease.scale).toBeCloseTo(now, 12)
  })

  test('the mean over a span stays between its ends, and one large span integrates the whole ease', () => {
    const ease = new PaceEase()
    ease.retarget(0.01)
    const mean = ease.advance(10_000)
    expect(mean).toBeGreaterThan(0.01)
    expect(mean).toBeLessThan(0.1)
    expect(ease.scale).toBe(0.01)
    expect(ease.advance(1000)).toBe(0.01)
  })

  test('the scale is clamped and the rung table is years per second over the 2.78 Myr of 1x', () => {
    expect(clampScale(1e-12)).toBe(MIN_SCALE)
    expect(clampScale(5)).toBe(MAX_SCALE)
    expect(clampScale(Number.NaN)).toBe(MAX_SCALE)
    expect(RUNG_SCALE.cosmic).toBe(1)
    expect(1 / RUNG_SCALE.galaxy).toBeCloseTo(27.8, 1)
    expect(1 / RUNG_SCALE.system).toBeCloseTo(2778, -1)
    expect(WORLD).toBeCloseTo(3.6e-7, 12)
    expect(WORLD * YEARS_PER_GAME_SECOND).toBeCloseTo(1, 9)
  })
})

describe('SimHost at the world rung', () => {
  test('steps land every 25.7 h of fake time, autosave fires between steps, effectiveSpeed is not 0, and the hash equals the unpaced run', () => {
    const host = slowHost(base)
    host.autosaveMs = 15_000
    host.handle({ type: 'command', command: { type: 'probeChoice', option: 4 } })
    const plain = hostFrom(base)
    plain.region.enqueueAt({ type: 'probeChoice', option: 4 }, plain.region.civ!.year())

    const landings: number[] = []
    let wall = 0
    let saves = 0
    let lastSteps = host.region.steps
    let effective = 0
    const target = base.steps + 3
    expect(STEP_SECONDS / 3600).toBeCloseTo(25.72, 2)
    while (host.region.steps < target) {
      wall += TICK_MS
      const { frame } = host.tick(TICK_MS)
      effective = frame.effectiveSpeed
      if (host.region.steps !== lastSteps) {
        landings.push(wall / 1000)
        lastSteps = host.region.steps
      }
      if (host.wantsSave(wall)) {
        saves++
        host.takeSave(wall)
      }
    }
    expect(landings).toHaveLength(3)
    for (let k = 0; k < 3; k++) {
      expect(Math.abs(landings[k] - (k + 1) * STEP_SECONDS)).toBeLessThan(2 * TICK_MS / 1000)
    }
    expect(saves).toBeGreaterThan(300)
    expect(effective).toBeGreaterThan(WORLD * 0.5)
    expect(effective).toBeLessThan(WORLD * 1.5)
    const paced = host.tick(0).frame
    expect(paced.paceScale).toBe(WORLD)
    expect(paced.speed).toBe(1)
    expect(paced.worldYear).toBe(host.region.civ!.year())
    expect(paced.worldYear).toBeGreaterThan(yearOfStep(2))

    while (plain.region.steps < target) {
      plain.region.step()
    }
    expect(settled(host)).toBe(settled(plain))
    const keyed = (target: SimHost): (number | undefined)[] => target.region.commandLog.filter((entry) => entry.year !== undefined).map((entry) => entry.year)
    expect(keyed(host)).toEqual(keyed(plain))
    expect(keyed(host)).toHaveLength(1)
  }, 120_000)

  test('a paused host makes no progress, so no autosave is due', () => {
    const host = slowHost(base)
    host.autosaveMs = 15_000
    host.tick(TICK_MS)
    expect(host.wantsSave(TICK_MS)).toBe(true)
    host.takeSave(TICK_MS)
    host.speed = 0
    host.tick(TICK_MS)
    expect(host.wantsSave(2 * TICK_MS)).toBe(false)
    expect(host.msUntilNextStep()).toBe(Infinity)
  })

  test('a resumed universe is not saved while its page arrives, unless a save is asked for', () => {
    const host = slowHost(base)
    host.autosaveMs = 15_000
    host.holdAutosave(0)
    host.tick(TICK_MS)
    expect(host.wantsSave(2999)).toBe(false)
    expect(host.wantsSave(3000)).toBe(true)
    host.handle({ type: 'save' })
    expect(host.wantsSave(TICK_MS)).toBe(true)
  })

  test('a save at a slow rung carries the world year and resumes exactly, with a choice still pending', () => {
    const live = slowHost(base)
    let wall = 0
    while (wall < 1.5 * STEP_SECONDS * 1000) {
      wall += TICK_MS
      live.tick(TICK_MS)
    }
    expect(live.region.steps).toBe(base.steps + 1)
    live.handle({ type: 'command', command: { type: 'probeChoice', option: 9 } })
    const save = live.takeSave(wall)
    const civ = live.region.civ!
    expect(save.worldYear).toBe(civ.year())
    expect(save.worldYear).toBeGreaterThan(civ.yearAt(save.steps)!)
    expect(save.snapshot.pending.map((entry) => entry.year)).toEqual([civ.year()])

    const resumed = hostFrom(save)
    expect(resumed.region.civ!.year()).toBe(save.worldYear)
    resumed.speed = 0
    resumed.handle({ type: 'setPace', scale: WORLD })
    resumed.tick(EASE_MAX_MS + 1)
    resumed.speed = 1
    const left = (host: SimHost): number => host.msUntilNextStep() / 1000
    expect(Math.abs(left(resumed) - left(live))).toBeLessThan(1.5)

    const target = base.steps + 3
    const plain = hostFrom(base)
    plain.region.enqueueAt({ type: 'probeChoice', option: 9 }, save.worldYear)
    while (plain.region.steps < target) {
      plain.region.step()
    }
    for (const host of [live, resumed]) {
      while (host.region.steps < target) {
        host.tick(TICK_MS)
      }
    }
    const expected = settled(plain)
    expect(settled(live)).toBe(expected)
    expect(settled(resumed)).toBe(expected)
  }, 120_000)

  test('a save keeps only the last command_log_keep log entries afterwards', () => {
    const host = hostFrom(base)
    for (let k = 0; k < COMMAND_LOG_KEEP + 76; k++) {
      host.handle({ type: 'command', command: { type: 'probeChoice', option: k } })
    }
    host.takeSave(0)
    host.region.step()
    expect(host.region.commandLog.length).toBeLessThanOrEqual(COMMAND_LOG_KEEP)
    expect(host.region.logLimit).toBe(COMMAND_LOG_KEEP)
  })
})

describe('SimHost without a running civ loop', () => {
  test('keeps the cosmic rate: scale 1, world year from the epoch clock, step-gated autosave', () => {
    const host = new SimHost({ seed: SEED, threads: 0, budgetMs: Infinity })
    host.speed = 1
    const first = host.tick(1000 * GAME_SIM.dt)
    expect(first.frame.paceScale).toBe(1)
    expect(first.frame.worldYear).toBe(0)
    expect(host.civPacer.active).toBe(false)
    host.handle({ type: 'setPace', scale: 0.5 })
    host.tick(EASE_MAX_MS + 1)
    expect(host.tick(0).frame.paceScale).toBe(0.5)
  })

  test('a banked game reads worldYear off the epoch clock', () => {
    const host = hostFrom(base)
    const frame = host.tick(0).frame
    expect(frame.epoch).toBe('cosmos')
    expect(frame.worldYear).toBe(host.region.civ!.year())
  })
})
