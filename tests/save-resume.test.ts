import { describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { deserialize, serialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { displayName, NameBook } from '../src/names/book'
import type { SaveRecord } from '../src/save/format'
import { bodyStateHash } from '../src/sim/stateHash'
import type { FeedRecord } from '../src/worker/feed'
import type { ResumeState } from '../src/worker/protocol'
import { openSimHost, SimHost } from '../src/worker/simHost'

const FIXTURE = new URL('./fixtures/save-seed2.2200.minds.v8.gz', import.meta.url).pathname
const FIXTURE_STEPS = 1000
const ROUND_TRIP_STEPS = 300
const TIMEOUT = 300_000

function loadFixture(): SaveRecord {
  return deserialize(gunzipSync(readFileSync(FIXTURE))) as SaveRecord
}

function savedUniverse(): SimHost {
  const host = new SimHost({ seed: 2, threads: 0 })
  host.handle({ type: 'command', command: { type: 'bang' } })
  stepsOf(host, ROUND_TRIP_STEPS)
  return host
}

function takeResume(host: SimHost): ResumeState {
  const save = structuredClone(host.takeSave(0))
  return { snapshot: save.snapshot, host: save.host }
}

function stepsOf(host: SimHost, count: number): void {
  for (let i = 0; i < count; i++) {
    host.region.step()
  }
}

describe('a committed save with stars, systems, names and saved bodies', () => {
  test('its planet systems, names and saved bodies survive load and 1000 steps, and every saved ref that leaves the window has a feed event naming it', () => {
    const record = loadFixture()
    const pageBefore = structuredClone(record.page)
    expect(record.snapshot.components.planetSystems?.length ?? 0).toBeGreaterThan(0)
    expect(record.page.saved?.map((ref) => ref.kind)).toEqual(['star', 'planet', 'moon'])
    const named = record.page.names.records.filter((rec) => rec.given !== undefined)
    expect(named.map((rec) => rec.given).sort()).toEqual(['Ardent', 'Corvin', 'Thessaly'])

    const opened = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host } })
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

describe('resuming a save', () => {
  test('a serialised save loads and runs on to the same bodies as the straight run', () => {
    const straight = savedUniverse()
    const copy = deserialize(serialize(takeResume(straight))) as ResumeState
    const opened = openSimHost({ seed: 2, threads: 0, resume: copy })
    expect(opened.ok).toBe(true)
    if (!opened.ok) {
      return
    }
    stepsOf(straight, ROUND_TRIP_STEPS)
    stepsOf(opened.host, ROUND_TRIP_STEPS)
    expect(bodyStateHash(opened.host.region.bodies)).toBe(bodyStateHash(straight.region.bodies))
  }, TIMEOUT)

  test('a snapshot with an unknown or a missing component is refused', () => {
    const resume = takeResume(savedUniverse())
    const extra = structuredClone(resume)
    extra.snapshot.components.ghostComponent = [[1, { x: 1 }]]
    expect(openSimHost({ seed: 2, threads: 0, resume: extra }).ok).toBe(false)
    const missing = structuredClone(resume)
    delete missing.snapshot.components[Object.keys(missing.snapshot.components)[0]]
    expect(openSimHost({ seed: 2, threads: 0, resume: missing }).ok).toBe(false)
  }, TIMEOUT)
})
