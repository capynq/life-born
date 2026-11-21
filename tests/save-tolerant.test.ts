import { describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { deserialize, serialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { bodyStateHash } from '../src/sim/stateHash'
import type { ResumeState } from '../src/worker/protocol'
import { openSimHost, SimHost } from '../src/worker/simHost'
import { RULES_VERSION, SIM_FINGERPRINT, type SaveRecord } from '../src/save/format'
import { isOlderUniverse, upgradeRecord } from '../src/save/migrate'
import type { Snapshot } from '../src/engine/snapshot'

const FIXTURE = new URL('./fixtures/save-f4c5694.v8.gz', import.meta.url).pathname
const FIXTURE_STEPS = 1000
const TIMEOUT = 300_000

function loadFixture(): SaveRecord {
  return deserialize(gunzipSync(readFileSync(FIXTURE))) as SaveRecord
}

function classicSave(steps: number): { snapshot: Snapshot; host: ResumeState['host'] } {
  const host = new SimHost({ seed: 2, threads: 0, cosmos: false, galaxy: 'classic' })
  host.handle({ type: 'command', command: { type: 'bang' } })
  while (host.region.steps < steps) {
    host.region.step()
  }
  const save = host.takeSave(0)
  return { snapshot: save.snapshot, host: save.host }
}

function stepsOf(host: SimHost, count: number): void {
  for (let i = 0; i < count; i++) {
    host.region.step()
  }
}

describe('an old save made by base f4c5694', () => {
  test('the committed fixture loads the way the page does and steps 1000 steps', () => {
    const record = loadFixture()
    expect(record.rules).toBeUndefined()
    const opened = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
    expect(opened.ok).toBe(true)
    if (!opened.ok) {
      return
    }
    const start = opened.host.region.steps
    stepsOf(opened.host, FIXTURE_STEPS)
    expect(opened.host.region.steps - start).toBe(FIXTURE_STEPS)
    expect(opened.host.region.bodies.count).toBeGreaterThan(0)
  }, TIMEOUT)

  test('the tolerant path gives the same universe as the strict path while the fingerprint matches', () => {
    const record = loadFixture()
    if (record.fingerprint !== SIM_FINGERPRINT) {
      expect(isOlderUniverse(record)).toBe(true)
      return
    }
    const strict = new SimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host } })
    const tolerant = new SimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: true } })
    expect(tolerant.migrated).toEqual({ missingComponents: [], droppedComponents: [], droppedCommands: 0 })
    stepsOf(strict, FIXTURE_STEPS)
    stepsOf(tolerant, FIXTURE_STEPS)
    expect(bodyStateHash(tolerant.region.bodies)).toBe(bodyStateHash(strict.region.bodies))
  }, TIMEOUT)

  test('an old record is upgraded to the current rules version', () => {
    const record = loadFixture()
    const upgraded = upgradeRecord(record)
    expect(upgraded.record.rules).toBe(RULES_VERSION)
    expect(isOlderUniverse({ fingerprint: 'an-older-build', rules: RULES_VERSION })).toBe(true)
  })
})

describe('a real rules change, rehearsed', () => {
  test('a classic save restored into galaxy=a runs 1000 steps with nothing dropped', () => {
    const save = classicSave(300)
    const host = new SimHost({ seed: 2, threads: 0, cosmos: false, galaxy: 'a', resume: { ...save, tolerant: true } })
    expect(host.migrated).toEqual({ missingComponents: [], droppedComponents: [], droppedCommands: 0 })
    const start = host.region.steps
    stepsOf(host, FIXTURE_STEPS)
    expect(host.region.steps - start).toBe(FIXTURE_STEPS)
  }, TIMEOUT)

  test('a save missing a registered component starts that component fresh and runs 1000 steps', () => {
    const save = classicSave(300)
    const [dropped] = Object.keys(save.snapshot.components)
    delete save.snapshot.components[dropped]
    const host = new SimHost({ seed: 2, threads: 0, cosmos: false, resume: { ...save, tolerant: true } })
    expect(host.migrated!.missingComponents).toEqual([dropped])
    stepsOf(host, FIXTURE_STEPS)
    expect(host.region.steps).toBeGreaterThan(300)
  }, TIMEOUT)

  test('a save with an unknown component and an unknown command drops both and runs 1000 steps', () => {
    const save = classicSave(300)
    save.snapshot.components.ghostComponent = [[1, { x: 1 }]]
    save.snapshot.pending.push({ step: 0, command: { type: 'ghostCommand' } } as never)
    save.snapshot.commandLog.push({ step: 0, command: { type: 'ghostCommand' } } as never)
    const host = new SimHost({ seed: 2, threads: 0, cosmos: false, resume: { ...save, tolerant: true } })
    expect(host.migrated!.droppedComponents).toEqual(['ghostComponent'])
    expect(host.migrated!.droppedCommands).toBe(2)
    stepsOf(host, FIXTURE_STEPS)
    expect(host.region.steps).toBeGreaterThan(300)
  }, TIMEOUT)
})

describe('a matching fingerprint keeps the strict path', () => {
  test('a component mismatch on a same-rules save is still refused', () => {
    const save = classicSave(300)
    save.snapshot.components.ghostComponent = [[1, { x: 1 }]]
    const opened = openSimHost({ seed: 2, threads: 0, cosmos: false, resume: save })
    expect(opened.ok).toBe(false)
    expect(isOlderUniverse({ fingerprint: SIM_FINGERPRINT })).toBe(false)
  }, TIMEOUT)

  test('a matching fingerprint with rules 0 counts as older (a fake RULES_VERSION-1 until RULES_VERSION is 2)', () => {
    expect(isOlderUniverse({ fingerprint: SIM_FINGERPRINT, rules: 0 })).toBe(true)
  })

  test('a snapshot missing a component is refused unless the save is marked older', () => {
    const save = classicSave(300)
    delete save.snapshot.components[Object.keys(save.snapshot.components)[0]]
    expect(openSimHost({ seed: 2, threads: 0, cosmos: false, resume: save }).ok).toBe(false)
    const tolerant = openSimHost({ seed: 2, threads: 0, cosmos: false, resume: { ...save, tolerant: true } })
    expect(tolerant.ok).toBe(true)
  }, TIMEOUT)

  test('a serialised classic save round-trips through the strict loader', () => {
    const save = classicSave(300)
    const copy = deserialize(serialize(save)) as ResumeState
    expect(openSimHost({ seed: 2, threads: 0, cosmos: false, resume: copy }).ok).toBe(true)
  }, TIMEOUT)
})
