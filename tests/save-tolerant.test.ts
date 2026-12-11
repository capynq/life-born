import { describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { deserialize, serialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { civDigestOf, civStateOf, civWorldOf } from '../src/features/civs'
import { lifeDigestOf, lifeFrame, lifeRowsOf, planetLifeDigestOf } from '../src/features/life'
import { LIFE_STRIDE } from '../src/features/life/types'
import { moonTopRung } from '../src/systems/moons'
import type { Region } from '../src/engine/region'
import { STAGE } from '../src/systems/civ/config'
import { SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { HOST_KINDS } from '../src/features/planetSystems/types'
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
const LIFE_STEPS = 600
const FIXTURE_LIFE_DIGEST = '99b7c4c39cf0872f'
const FIXTURE_PLANET_LIFE_DIGEST = '8549b8afae0e7ba3'
const MINDS_FIXTURE = new URL('./fixtures/save-d8c5077.minds.v8.gz', import.meta.url).pathname
const MINDS_STEPS = 300
const FIXTURE_CIV_DIGEST = '3f53819538281e41'
const MINDS_CIV_DIGEST = '03d88a05f43cfc41'
const TIMEOUT = 300_000

function loadFixture(): SaveRecord {
  return deserialize(gunzipSync(readFileSync(FIXTURE))) as SaveRecord
}

function loadSecondFixture(): SaveRecord {
  return deserialize(gunzipSync(readFileSync(SECOND_FIXTURE))) as SaveRecord
}

function savedUniverse(steps: number): { snapshot: Snapshot; host: ResumeState['host'] } {
  const host = new SimHost({ seed: 2, threads: 0 })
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

/* An old save has no moon or rogue life; once loaded, every moon and rogue spell starts fresh (no earlier than one stride before the load), and none passes its cap. Returns the moon and rogue entries. */
function freshWorlds(record: SaveRecord, region: Region, loadedAt: number): number {
  const saved = record.snapshot.components.planetSystems as [number, SystemRecord][] | undefined
  expect((saved ?? []).every(([, r]) => r.moonLife === undefined && (r.rogueIdx === 255 || r.life === undefined))).toBe(true)
  let count = 0
  for (const [, r] of region.component<SystemRecord>(SYSTEM_COMPONENT).entries()) {
    const worlds = r.rogueIdx === 255 ? (r.moonLife ?? []) : (r.life ?? [])
    for (const entry of worlds) {
      expect(entry.since).toBeGreaterThanOrEqual(loadedAt - LIFE_STRIDE)
      expect(entry.rung).toBeLessThanOrEqual(moonTopRung(entry.mode === 0 ? 2 : entry.mode))
      count++
    }
  }
  return count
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
    const loadedAt = opened.host.region.time
    stepsOf(opened.host, FIXTURE_STEPS)
    expect(opened.host.region.steps - start).toBe(FIXTURE_STEPS)
    expect(opened.host.region.bodies.count).toBeGreaterThan(0)
    freshWorlds(record, opened.host.region, loadedAt)
  }, TIMEOUT)

  test('the tolerant path gives the same universe as the strict path while the fingerprint matches', () => {
    const record = loadFixture()
    if (record.fingerprint !== SIM_FINGERPRINT) {
      expect(isOlderUniverse(record)).toBe(true)
      return
    }
    const strict = new SimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host } })
    const tolerant = new SimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: true } })
    expect(tolerant.migrated).toEqual({ missingComponents: [], droppedComponents: [], droppedCommands: 0, missingFeatureState: [] })
    stepsOf(strict, FIXTURE_STEPS)
    stepsOf(tolerant, FIXTURE_STEPS)
    expect(bodyStateHash(tolerant.region.bodies)).toBe(bodyStateHash(strict.region.bodies))
  }, TIMEOUT)

  test('an old record is upgraded to the current rules version with only the options that remain', () => {
    for (const record of [loadFixture(), loadSecondFixture()]) {
      expect(record.rules ?? 1).toBe(1)
      expect((record.options as unknown as { galaxy: string }).galaxy).toBe('classic')
      const upgraded = upgradeRecord(record)
      expect(upgraded.record.rules).toBe(RULES_VERSION)
      expect(Object.keys(upgraded.record.options).sort()).toEqual(['fate', 'scale', 'spin', 'voidContrast'])
      expect(upgraded.record.key).toBe(record.key)
      expect(isOlderUniverse({ fingerprint: 'an-older-build', rules: RULES_VERSION })).toBe(true)
    }
  })
})

describe('life on an old save that has none', () => {
  const fresh: number[] = []

  function backfilled(): SimHost {
    const record = loadSecondFixture()
    const opened = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
    if (!opened.ok) {
      throw new Error('the fixture was refused')
    }
    const loadedAt = opened.host.region.time
    stepsOf(opened.host, LIFE_STEPS)
    fresh.push(freshWorlds(record, opened.host.region, loadedAt))
    return opened.host
  }

  test('the 0d09c47 fixture has no life, then every star and white dwarf gets its entries, the same way twice', () => {
    const first = backfilled()
    const second = backfilled()
    const { region } = first
    const records = region.component<SystemRecord>(SYSTEM_COMPONENT).entries()
    const hosts = records.filter(([id]) => HOST_KINDS.includes(region.bodies.kind[region.bodies.indexOf(id)]))
    expect(hosts.length).toBeGreaterThan(100)
    expect(hosts.every(([, record]) => record.life !== undefined)).toBe(true)
    const rows = lifeRowsOf(lifeFrame(region))
    expect(rows.length).toBeGreaterThan(50)
    expect(rows.some((row) => row.mode === 1)).toBe(true)
    expect(rows.some((row) => row.mode === 2)).toBe(true)
    expect(lifeDigestOf(first.region)).toBe(lifeDigestOf(second.region))
    expect(planetLifeDigestOf(first.region)).toBe(FIXTURE_PLANET_LIFE_DIGEST)
    expect(lifeDigestOf(first.region)).toBe(FIXTURE_LIFE_DIGEST)
    expect(fresh[0]).toBeGreaterThan(0)
    const civs = civWorldOf(first.region)
    expect(civs).not.toBeNull()
    expect(civs!.civs).toHaveLength(0)
    expect(civs!.graph.n).toBeGreaterThan(100)
    expect(civDigestOf(first.region)).toBe(civDigestOf(second.region))
    expect(civDigestOf(first.region)).toBe(FIXTURE_CIV_DIGEST)
  }, TIMEOUT)
})

describe('civs on an old save that has none', () => {
  function opened(): SimHost {
    const record = deserialize(gunzipSync(readFileSync(MINDS_FIXTURE))) as SaveRecord
    expect(record.rules).toBe(11)
    expect(record.snapshot.featureState.civs).toBeUndefined()
    const result = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
    if (!result.ok) {
      throw new Error('the minds fixture was refused')
    }
    const loadedAt = result.host.region.time
    stepsOf(result.host, MINDS_STEPS)
    expect(freshWorlds(record, result.host.region, loadedAt)).toBeGreaterThan(0)
    return result.host
  }

  test('the minds fixture back-fills one civ per world with minds, the same way twice', () => {
    const first = opened()
    const second = opened()
    const w = civWorldOf(first.region)!
    expect(w.civs.length).toBe(2)
    expect(w.civs.every((civ) => civ.parent === -1 && civ.stage >= STAGE.rising)).toBe(true)
    expect(civDigestOf(first.region)).toBe(civDigestOf(second.region))
    expect(civDigestOf(first.region)).toBe(MINDS_CIV_DIGEST)
    expect(civStateOf(first.region).lifeWait).toEqual([])
  }, TIMEOUT)

  test('a save from before life lists its hosts, and refreshes drop them as life back-fills them', () => {
    const record = loadSecondFixture()
    const result = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
    if (!result.ok) {
      throw new Error('the fixture was refused')
    }
    const state = civStateOf(result.host.region)
    const waiting = state.lifeWait.length
    expect(waiting).toBeGreaterThan(100)
    stepsOf(result.host, LIFE_STEPS)
    expect(state.lifeWait.length).toBeLessThan(waiting)
  }, TIMEOUT)
})

describe('a real rules change, rehearsed', () => {
  test('a save missing a registered component starts that component fresh and runs 1000 steps', () => {
    const save = savedUniverse(300)
    const [dropped] = Object.keys(save.snapshot.components)
    delete save.snapshot.components[dropped]
    const host = new SimHost({ seed: 2, threads: 0, resume: { ...save, tolerant: true } })
    expect(host.migrated!.missingComponents).toEqual([dropped])
    stepsOf(host, FIXTURE_STEPS)
    expect(host.region.steps).toBeGreaterThan(300)
  }, TIMEOUT)

  test('a save with an unknown component and an unknown command drops both and runs 1000 steps', () => {
    const save = savedUniverse(300)
    save.snapshot.components.ghostComponent = [[1, { x: 1 }]]
    save.snapshot.pending.push({ step: 0, command: { type: 'ghostCommand' } } as never)
    save.snapshot.commandLog.push({ step: 0, command: { type: 'ghostCommand' } } as never)
    const host = new SimHost({ seed: 2, threads: 0, resume: { ...save, tolerant: true } })
    expect(host.migrated!.droppedComponents).toEqual(['ghostComponent'])
    expect(host.migrated!.droppedCommands).toBe(2)
    stepsOf(host, FIXTURE_STEPS)
    expect(host.region.steps).toBeGreaterThan(300)
  }, TIMEOUT)
})

describe('a construction-time feature state key that the save lacks', () => {
  test('a tolerant restore keeps the fresh key, reports it, and runs 1000 steps', () => {
    const save = savedUniverse(300)
    expect(Object.hasOwn(save.snapshot.featureState, 'dustCap')).toBe(true)
    const fresh = new SimHost({ seed: 2, threads: 0 })
    delete save.snapshot.featureState.dustCap
    const host = new SimHost({ seed: 2, threads: 0, resume: { ...save, tolerant: true } })
    expect(Object.hasOwn(host.region.featureState, 'dustCap')).toBe(true)
    expect(host.region.featureState.dustCap).toEqual(fresh.region.featureState.dustCap)
    expect(host.migrated!.missingFeatureState).toEqual(['dustCap'])
    stepsOf(host, FIXTURE_STEPS)
    expect(host.region.steps).toBeGreaterThan(300)
  }, TIMEOUT)

  test('a strict restore of the same save still leaves the key out', () => {
    const save = savedUniverse(300)
    delete save.snapshot.featureState.dustCap
    const host = new SimHost({ seed: 2, threads: 0, resume: save })
    expect(Object.hasOwn(host.region.featureState, 'dustCap')).toBe(false)
    expect(host.migrated).toBeNull()
    stepsOf(host, FIXTURE_STEPS)
    expect(host.region.steps).toBeGreaterThan(300)
  }, TIMEOUT)
})

describe('a matching fingerprint keeps the strict path', () => {
  test('a component mismatch on a same-rules save is still refused', () => {
    const save = savedUniverse(300)
    save.snapshot.components.ghostComponent = [[1, { x: 1 }]]
    const opened = openSimHost({ seed: 2, threads: 0, resume: save })
    expect(opened.ok).toBe(false)
    expect(isOlderUniverse({ fingerprint: SIM_FINGERPRINT, rules: RULES_VERSION })).toBe(false)
  }, TIMEOUT)

  test('a matching fingerprint with rules 1 counts as older', () => {
    expect(isOlderUniverse({ fingerprint: SIM_FINGERPRINT, rules: 1 })).toBe(true)
    expect(isOlderUniverse({ fingerprint: SIM_FINGERPRINT, rules: RULES_VERSION })).toBe(false)
  })

  test('a snapshot missing a component is refused unless the save is marked older', () => {
    const save = savedUniverse(300)
    delete save.snapshot.components[Object.keys(save.snapshot.components)[0]]
    expect(openSimHost({ seed: 2, threads: 0, resume: save }).ok).toBe(false)
    const tolerant = openSimHost({ seed: 2, threads: 0, resume: { ...save, tolerant: true } })
    expect(tolerant.ok).toBe(true)
  }, TIMEOUT)

  test('a serialised save round-trips through the strict loader', () => {
    const save = savedUniverse(300)
    const copy = deserialize(serialize(save)) as ResumeState
    expect(openSimHost({ seed: 2, threads: 0, resume: copy }).ok).toBe(true)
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
