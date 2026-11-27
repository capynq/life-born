import { describe, expect, test } from 'bun:test'
import { serialize } from 'node:v8'
import { civDigestOf } from '../src/features/civs'
import { lifeDigestOf } from '../src/features/life'
import type { SystemRecord } from '../src/features/planetSystems'
import { bodyStateHash, fullStateHash } from '../src/sim/stateHash'
import type { ResumeState, WorkerSave } from '../src/worker/protocol'
import { SimHost, startTickLoop } from '../src/worker/simHost'
import { configUniverseDefaults, optionsFromSearch } from '../src/save/boot'
import type { UniverseOptions } from '../src/save/format'
import { applyEachPower, digestsOf } from './helpers/handPowers'

const SEED = 2
const SAVE_STEP = 3000
const RESUME_STEP = 3900
const FULL_STEP = 9000
const LIFE_SAVE_STEP = 6000
const LIFE_END_STEP = 9000
const CIV_DIGEST = '71d15b844d6b0ea8'
const HAND_END_STEP = 7200
const HAND_DIGEST = '625b23a42851cb60'
const TIMEOUT = 120_000

function bangedHost(): SimHost {
  const host = new SimHost({ seed: SEED, threads: 0 })
  host.handle({ type: 'command', command: { type: 'bang' } })
  return host
}

function runTo(host: SimHost, steps: number): void {
  while (host.region.steps < steps) {
    host.region.step()
  }
}

function resumeFrom(save: WorkerSave): SimHost {
  return new SimHost({ seed: SEED, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
}

function hostFor(options: UniverseOptions, resume?: ResumeState): SimHost {
  return new SimHost({
    seed: SEED,
    threads: 0,
    fate: options.fate,
    resume,
  })
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function until(condition: () => boolean, limitMs: number): Promise<void> {
  const started = performance.now()
  while (!condition()) {
    if (performance.now() - started > limitMs) {
      throw new Error('condition not reached in time')
    }
    await sleep(5)
  }
}

describe('resume is exact', () => {
  test('a lean save at step 3,000 continued 900 steps matches the uninterrupted hash', () => {
    const straight = bangedHost()
    runTo(straight, RESUME_STEP)
    const expected = bodyStateHash(straight.region.bodies)

    const live = bangedHost()
    runTo(live, SAVE_STEP)
    const save = live.takeSave(0)
    runTo(live, RESUME_STEP)
    expect(bodyStateHash(live.region.bodies)).toBe(expected)

    const resumed = resumeFrom(save)
    expect(resumed.region.steps).toBe(SAVE_STEP)
    runTo(resumed, RESUME_STEP)
    expect(bodyStateHash(resumed.region.bodies)).toBe(expected)
  }, TIMEOUT)

  test('a save at step 6,000 carries the life entries, open moon spells among them, and the resumed run ends with the same life digest', () => {
    const straight = bangedHost()
    runTo(straight, LIFE_SAVE_STEP)
    const live = bangedHost()
    runTo(live, LIFE_SAVE_STEP)
    const save = structuredClone(live.takeSave(0))
    const atSave = lifeDigestOf(live.region)
    const moonSpells = (save.snapshot.components.planetSystems as [number, SystemRecord][]).flatMap(([, record]) => record.moonLife ?? []).filter((entry) => entry.mode !== 0)
    expect(moonSpells.length).toBeGreaterThan(0)
    runTo(straight, LIFE_END_STEP)
    const expected = lifeDigestOf(straight.region)
    expect(expected).not.toBe(atSave)

    const resumed = resumeFrom(save)
    expect(lifeDigestOf(resumed.region)).toBe(atSave)
    runTo(resumed, LIFE_END_STEP)
    expect(bodyStateHash(resumed.region.bodies)).toBe(bodyStateHash(straight.region.bodies))
    expect(lifeDigestOf(resumed.region)).toBe(expected)
    expect(civDigestOf(resumed.region)).toBe(civDigestOf(straight.region))
    expect(civDigestOf(straight.region)).toBe(CIV_DIGEST)
  }, TIMEOUT)

  test('a save at step 6,000 taken after one comet, one shield and one climate step resumes to the same bodies, life, civs and hand (LB-8), and the hand digest is pinned', () => {
    const live = bangedHost()
    runTo(live, LIFE_SAVE_STEP)
    applyEachPower(live)
    const save = structuredClone(live.takeSave(0))
    runTo(live, HAND_END_STEP)
    const expected = digestsOf(live)
    const resumed = resumeFrom(save)
    runTo(resumed, HAND_END_STEP)
    expect(digestsOf(resumed)).toEqual(expected)
    expect(expected.hand).toBe(HAND_DIGEST)
  }, TIMEOUT)

  test('every saved column comes back exactly, the metal, rot, rotAge and progenitor columns included', () => {
    const straight = bangedHost()
    runTo(straight, RESUME_STEP)
    const expected = fullStateHash(straight.region.bodies)

    const live = bangedHost()
    runTo(live, SAVE_STEP)
    const save = live.takeSave(0)
    const resumed = resumeFrom(save)
    runTo(resumed, RESUME_STEP)
    expect(fullStateHash(resumed.region.bodies)).toBe(expected)

    /* rot, rotAge and progenitor are display-only; metal is left out because metal-aware planets decide which rogues a death releases */
    const lossy = structuredClone(save)
    for (const column of ['rot', 'rotAge', 'progenitor']) {
      lossy.snapshot.bodies.arrays[column].fill(0)
    }
    const dropped = resumeFrom(lossy)
    runTo(dropped, RESUME_STEP)
    expect(bodyStateHash(dropped.region.bodies)).toBe(bodyStateHash(straight.region.bodies))
    expect(fullStateHash(dropped.region.bodies)).not.toBe(expected)
  }, TIMEOUT)

  test('the same holds through a structured-clone round trip into a new SimHost', () => {
    const straight = bangedHost()
    runTo(straight, RESUME_STEP)
    const expected = bodyStateHash(straight.region.bodies)

    const live = bangedHost()
    runTo(live, SAVE_STEP)
    const copy = structuredClone(live.takeSave(0))
    const resumed = new SimHost({ seed: SEED, threads: 0, resume: { snapshot: copy.snapshot, host: copy.host } })
    runTo(resumed, RESUME_STEP)
    expect(bodyStateHash(resumed.region.bodies)).toBe(expected)
  }, TIMEOUT)

  test('the lean snapshot has no collisions state and is under 2 mb at 9,000 steps', () => {
    const host = bangedHost()
    runTo(host, FULL_STEP)
    const save = host.takeSave(0)
    expect(Object.hasOwn(save.snapshot.featureState, 'collisions')).toBe(false)
    expect(Object.hasOwn(host.region.featureState, 'collisions')).toBe(true)
    expect(serialize(save.snapshot).byteLength).toBeLessThan(2 * 1024 * 1024)
  }, TIMEOUT)

  test('a save is emitted right after a frame with the same step', async () => {
    const host = bangedHost()
    let guard = 0
    while (!host.saveEligible() && guard++ < 60_000) {
      host.region.step()
    }
    expect(host.saveEligible()).toBe(true)

    const order: string[] = []
    let frameSteps = -1
    let saveSteps = -2
    let frameBeforeSave = -3
    const loop = startTickLoop(
      host,
      (result) => {
        order.push('frame')
        frameSteps = result.frame.steps
      },
      (save) => {
        order.push('save')
        saveSteps = save.steps
        frameBeforeSave = frameSteps
      },
    )
    host.handle({ type: 'save' })
    await until(() => order.includes('save'), 10_000)
    loop.stop()
    expect(order[order.indexOf('save') - 1]).toBe('frame')
    expect(saveSteps).toBe(frameBeforeSave)
    expect(order.filter((name) => name === 'save')).toHaveLength(1)
  }, TIMEOUT)

  test('no save before the bang or before 30 sim-seconds', () => {
    const fresh = new SimHost({ seed: SEED, threads: 0 })
    fresh.handle({ type: 'save' })
    expect(fresh.wantsSave(0)).toBe(false)

    const early = bangedHost()
    runTo(early, 600)
    expect(early.region.time).toBeLessThan(30)
    early.handle({ type: 'save' })
    expect(early.wantsSave(0)).toBe(false)
    expect(early.saveRequested).toBe(false)
  }, TIMEOUT)
})

describe('a save resumes as the universe it was made in', () => {
  const defaults = configUniverseDefaults()

  for (const search of ['?seed=2', '?seed=2&fate=crunch']) {
    test(`${search} resumes bit for bit in its own universe`, () => {
      const options = optionsFromSearch(search, defaults)
      const straight = hostFor(options)
      straight.handle({ type: 'command', command: { type: 'bang' } })
      runTo(straight, RESUME_STEP)
      const expected = bodyStateHash(straight.region.bodies)

      const live = hostFor(options)
      live.handle({ type: 'command', command: { type: 'bang' } })
      runTo(live, SAVE_STEP)
      const save = structuredClone(live.takeSave(0))
      const stored: UniverseOptions = structuredClone(options)

      const resumed = hostFor(stored, { snapshot: save.snapshot, host: save.host })
      expect(resumed.region.steps).toBe(SAVE_STEP)
      expect(resumed.region.cosmic).not.toBeNull()
      runTo(resumed, RESUME_STEP)
      expect(bodyStateHash(resumed.region.bodies)).toBe(expected)
    }, TIMEOUT)
  }
})
