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
import { displayName, NameBook } from '../src/names/book'
import type { FeedRecord } from '../src/worker/feed'

const FIXTURE = new URL('./fixtures/save-f4c5694.v8.gz', import.meta.url).pathname
const SECOND_FIXTURE = new URL('./fixtures/save-0d09c47.v8.gz', import.meta.url).pathname
const FIXTURE_STEPS = 1000
const TIMEOUT = 300_000

function loadFixture(): SaveRecord {
  return deserialize(gunzipSync(readFileSync(FIXTURE))) as SaveRecord
}

function loadSecondFixture(): SaveRecord {
  return deserialize(gunzipSync(readFileSync(SECOND_FIXTURE))) as SaveRecord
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
    const strict = new SimHost({ seed: record.seed, threads: 0, galaxy: 'classic', resume: { snapshot: record.snapshot, host: record.host } })
    const tolerant = new SimHost({ seed: record.seed, threads: 0, galaxy: 'classic', resume: { snapshot: record.snapshot, host: record.host, tolerant: true } })
    expect(tolerant.migrated).toEqual({ missingComponents: [], droppedComponents: [], droppedCommands: 0, missingFeatureState: [] })
    stepsOf(strict, FIXTURE_STEPS)
    stepsOf(tolerant, FIXTURE_STEPS)
    expect(bodyStateHash(tolerant.region.bodies)).toBe(bodyStateHash(strict.region.bodies))
  }, TIMEOUT)

  test('an old record is upgraded to the current rules version and galaxy A', () => {
    for (const record of [loadFixture(), loadSecondFixture()]) {
      expect(record.rules ?? 1).toBe(1)
      expect(record.options.galaxy).toBe('classic')
      const upgraded = upgradeRecord(record)
      expect(upgraded.record.rules).toBe(RULES_VERSION)
      expect(upgraded.record.options.galaxy).toBe('a')
      expect(upgraded.record.key).toBe(record.key)
      expect(isOlderUniverse({ fingerprint: 'an-older-build', rules: RULES_VERSION })).toBe(true)
    }
  })
})

describe('a real rules change, rehearsed', () => {
  test('a classic save restored into galaxy=a runs 1000 steps with nothing dropped', () => {
    const save = classicSave(300)
    const host = new SimHost({ seed: 2, threads: 0, cosmos: false, galaxy: 'a', resume: { ...save, tolerant: true } })
    expect(host.migrated).toEqual({ missingComponents: [], droppedComponents: [], droppedCommands: 0, missingFeatureState: [] })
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

describe('a construction-time feature state key that the save lacks', () => {
  test('a tolerant restore keeps the fresh key, reports it, and runs 1000 steps', () => {
    const save = classicSave(300)
    expect(Object.hasOwn(save.snapshot.featureState, 'starGrowth')).toBe(true)
    const fresh = new SimHost({ seed: 2, threads: 0, cosmos: false })
    delete save.snapshot.featureState.starGrowth
    const host = new SimHost({ seed: 2, threads: 0, cosmos: false, resume: { ...save, tolerant: true } })
    expect(Object.hasOwn(host.region.featureState, 'starGrowth')).toBe(true)
    expect(host.region.featureState.starGrowth).toEqual(fresh.region.featureState.starGrowth)
    expect(host.migrated!.missingFeatureState).toEqual(['starGrowth'])
    stepsOf(host, FIXTURE_STEPS)
    expect(host.region.steps).toBeGreaterThan(300)
  }, TIMEOUT)

  test('a strict restore of the same save still leaves the key out', () => {
    const save = classicSave(300)
    delete save.snapshot.featureState.starGrowth
    const host = new SimHost({ seed: 2, threads: 0, cosmos: false, resume: save })
    expect(Object.hasOwn(host.region.featureState, 'starGrowth')).toBe(false)
    expect(host.migrated).toBeNull()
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
    expect(isOlderUniverse({ fingerprint: SIM_FINGERPRINT, rules: RULES_VERSION })).toBe(false)
  }, TIMEOUT)

  test('a matching fingerprint with rules 1 counts as older', () => {
    expect(isOlderUniverse({ fingerprint: SIM_FINGERPRINT, rules: 1 })).toBe(true)
    expect(isOlderUniverse({ fingerprint: SIM_FINGERPRINT, rules: RULES_VERSION })).toBe(false)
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

describe('a second old save with stars, systems, names and saved bodies (save-0d09c47)', () => {
  test('its planet systems, names and saved bodies survive load and 1000 steps, and every saved ref that leaves the window has a feed event naming it', () => {
    const record = loadSecondFixture()
    const pageBefore = structuredClone(record.page)
    expect(record.snapshot.components.planetSystems?.length ?? 0).toBeGreaterThan(0)
    expect(record.page.saved?.map((ref) => ref.kind)).toEqual(['star', 'planet', 'moon'])
    const named = record.page.names.records.filter((rec) => rec.given !== undefined)
    expect(named.map((rec) => rec.given).sort()).toEqual(['Ardent', 'Corvin', 'Thessaly'])

    const opened = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
    expect(opened.ok).toBe(true)
    if (!opened.ok) {
      return
    }
    const start = opened.host.region.steps
    const feed: FeedRecord[] = []
    for (let i = 1; i <= FIXTURE_STEPS; i++) {
      opened.host.region.step()
      if (i % 30 === 0) {
        feed.push(...opened.host.snapshot(0).frame.events)
      }
    }
    feed.push(...opened.host.snapshot(0).frame.events)
    expect(opened.host.region.steps - start).toBe(FIXTURE_STEPS)

    const after = opened.host.region.snapshot()
    expect(after.components.planetSystems?.length ?? 0).toBeGreaterThan(0)

    expect(record.page).toEqual(pageBefore)
    const book = new NameBook(record.seed)
    book.importState(record.page.names)
    for (const rec of named) {
      expect(rec.body).not.toBeNull()
      expect(book.nameOfBody(rec.body as number)).toBe(displayName(rec))
    }

    for (const ref of record.page.saved ?? []) {
      if (opened.host.region.bodies.indexOf(ref.id) >= 0) {
        expect(after.components.planetSystems?.some(([id]) => id === ref.id)).toBe(true)
        continue
      }
      expect(feed.some((event) => event.subjectId === ref.id || event.otherId === ref.id)).toBe(true)
    }
  }, TIMEOUT)
})
