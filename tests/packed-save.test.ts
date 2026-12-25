import { describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { deserialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { civDigestOf } from '../src/features/civs'
import { lifeDigestOf } from '../src/features/life'
import { fullStateHash } from '../src/sim/stateHash'
import { commitSave, memorySaveStore, memoryStorage, readIndex, type SaveStore } from '../src/save/db'
import { SAVE_FORMAT, type SaveRecord, type StoredRecord } from '../src/save/format'
import { openRecord, packRecord, packSimState, unpackSimState, type SimState } from '../src/save/packed'
import { SAVE_FAILED_HINT, SavePersistence } from '../src/save/persist'
import { openUniverseBytes } from '../src/save/universeIO'
import { writeUniverseFile } from '../src/save/universeFile'
import { SimHost } from '../src/worker/simHost'

const TIMEOUT = 180_000
const LATE = new URL('./fixtures/save-seed4.6012.coarse.v8.gz', import.meta.url).pathname
const SEED = 2
const SAVE_STEP = 6000
const END_STEP = 9000
const LATE_STEPS = 300

function lateRecord(): SaveRecord {
  return deserialize(gunzipSync(readFileSync(LATE))) as SaveRecord
}

/* A packed save writes each object where it is met, so an object held twice would come back as two, and a hole would come back as null. */
function unfaithful(root: unknown): string[] {
  const seen = new Map<object, string>()
  const found: string[] = []
  const walk = (value: unknown, path: string): void => {
    if (typeof value !== 'object' || value === null) {
      return
    }
    const before = seen.get(value)
    if (before !== undefined) {
      found.push(`${path} is also ${before}`)
      return
    }
    seen.set(value, path)
    if (ArrayBuffer.isView(value)) {
      return
    }
    if (value instanceof Map || value instanceof Set) {
      let at = 0
      for (const entry of value) {
        const [key, held] = value instanceof Map ? (entry as [unknown, unknown]) : [undefined, entry]
        walk(key, `${path}.${at}.key`)
        walk(held, `${path}.${at}`)
        at++
      }
      return
    }
    if (Array.isArray(value) && Object.keys(value).length !== value.length) {
      found.push(`${path} has holes or named entries`)
    }
    for (const [key, held] of Object.entries(value)) {
      walk(held, `${path}.${key}`)
    }
  }
  walk(root, 'save')
  return found
}

function sameWorlds(host: SimHost, other: SimHost): void {
  expect(fullStateHash(other.region.bodies)).toBe(fullStateHash(host.region.bodies))
  expect(lifeDigestOf(other.region)).toBe(lifeDigestOf(host.region))
  expect(civDigestOf(other.region)).toBe(civDigestOf(host.region))
}

function runTo(host: SimHost, steps: number): void {
  while (host.region.steps < steps) {
    host.region.step()
  }
}

function pageOf(record: SaveRecord, store: SaveStore, told: string[]): SavePersistence {
  return new SavePersistence({
    seed: record.seed,
    options: record.options,
    mode: 'explore',
    store,
    resumed: null,
    readAutosave: () => true,
    writeAutosave: () => {},
    setWorkerAutosave: () => {},
    requestSave: () => {},
    latest: () => ({ count: 0, kind: [], id: [] }) as never,
    peekFeed: () => [],
    pieces: () => record.page,
    isHabitable: () => false,
    yourStars: () => 0,
    galaxyCount: () => 0,
    observeNames: () => {},
    notify: (text) => told.push(text),
    flashSaved: () => {},
  })
}

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20))

describe('the packed form of a save', () => {
  test('gives back special numbers, missing values, maps, sets and typed columns', async () => {
    const world = {
      snapshot: { nan: NaN, minus: -0, up: Infinity, down: -Infinity, gone: undefined, list: [undefined, -0, NaN], $odd: 1 },
      host: { map: new Map<unknown, unknown>([[3, { a: -0 }], ['b', NaN]]), set: new Set([1, Infinity]), floats: Float64Array.from([NaN, -0, Infinity]), bytes: Uint8Array.from([0, 255]), ints: Int32Array.from([-1, 7]).subarray(1) },
    } as unknown as SimState
    const back = await unpackSimState(packSimState(world))
    expect(back).toStrictEqual(world)
    expect(Object.is((back.snapshot as unknown as { minus: number }).minus, -0)).toBe(true)
    expect(Object.hasOwn(back.snapshot, 'gone')).toBe(true)
  })

  test('gives back a late save, and a world resumed from it runs like the one resumed from a copy', async () => {
    const record = lateRecord()
    const world = { snapshot: record.snapshot, host: record.host }
    expect(unfaithful(world)).toEqual([])
    const back = await unpackSimState(packSimState(world))
    expect(back).toStrictEqual(world)
    const copy = structuredClone(world)
    const plain = new SimHost({ seed: record.seed, threads: 0, fate: record.options.fate, resume: copy })
    const packed = new SimHost({ seed: record.seed, threads: 0, fate: record.options.fate, resume: back })
    runTo(plain, plain.region.steps + LATE_STEPS)
    runTo(packed, plain.region.steps)
    sameWorlds(plain, packed)
  }, TIMEOUT)

  test('a live save holds no object twice, and a world resumed from it runs like the uninterrupted one', async () => {
    const live = new SimHost({ seed: SEED, threads: 0 })
    live.handle({ type: 'command', command: { type: 'bang' } })
    runTo(live, SAVE_STEP)
    const { snapshot, host } = live.takeSave(0)
    expect(unfaithful({ snapshot, host })).toEqual([])
    const blob = packSimState({ snapshot, host })
    runTo(live, END_STEP)
    const resumed = new SimHost({ seed: SEED, threads: 0, resume: await unpackSimState(blob) })
    runTo(resumed, END_STEP)
    sameWorlds(live, resumed)
  }, TIMEOUT)
})

describe('a packed save in the store', () => {
  test('is put, got back whole and gone with the universe that made room', async () => {
    const store = memorySaveStore()
    const storage = memoryStorage()
    const record = lateRecord()
    const entries = [1, 2, 3, 4].map((at) => ({ ...record, key: `u${at}`, savedAt: at }))
    for (const entry of entries) {
      await commitSave(store, storage, packRecord(entry), 'u1')
    }
    expect(await store.get('u4')).toStrictEqual(entries[3])
    expect(await store.get('u1')).toBeUndefined()
    expect(readIndex(storage).map((entry) => entry.key).sort()).toEqual(['u2', 'u3', 'u4'])
  }, TIMEOUT)

  test('of another format is handed back as it lies and stays', async () => {
    const store = memorySaveStore()
    const stored = { ...packRecord(lateRecord()), format: SAVE_FORMAT - 1 } as StoredRecord
    await store.put(stored)
    const found = await store.get(stored.key)
    expect(found?.format).toBe(SAVE_FORMAT - 1)
    expect(found !== undefined && 'snapshot' in found).toBe(false)
  })

  test('whose bytes are damaged is not read', async () => {
    const store = memorySaveStore()
    const stored = packRecord(lateRecord())
    await store.put({ ...stored, packed: stored.packed.slice(0, 1000) })
    await expect(store.get(stored.key)).rejects.toThrow()
    await store.put({ ...stored, packed: stored.packed.slice(0, stored.packed.size - 8) })
    await expect(store.get(stored.key)).rejects.toThrow()
  })

  test('is what an opened file becomes', async () => {
    const store = memorySaveStore()
    const record = lateRecord()
    const result = await openUniverseBytes(await writeUniverseFile(record), store, memoryStorage())
    expect(result.ok).toBe(true)
    const found = await store.get(record.key)
    expect({ snapshot: found?.snapshot, host: found?.host }).toStrictEqual({ snapshot: record.snapshot, host: record.host })
  }, TIMEOUT)

  test('goes to an export unpacked', async () => {
    const record = lateRecord()
    const persist = pageOf(record, memorySaveStore(), [])
    const asked = persist.exportNow()
    persist.onSave({ packed: packSimState(record), steps: record.steps, time: 1, epochTime: 1, worldYear: 0 })
    const given = await asked
    expect(given?.snapshot).toStrictEqual(record.snapshot)
    expect(given?.host).toStrictEqual(record.host)
    expect((await openRecord(packRecord(record))).snapshot).toStrictEqual(record.snapshot)
  }, TIMEOUT)

  test('that the browser refuses is told to the player once', async () => {
    const record = lateRecord()
    const told: string[] = []
    const store: SaveStore = { ...memorySaveStore(), put: () => Promise.reject(new Error('full')) }
    const persist = pageOf(record, store, told)
    for (let turn = 0; turn < 2; turn++) {
      persist.onSave({ packed: packSimState(record), steps: record.steps, time: 1, epochTime: 1, worldYear: 0 })
      await settled()
    }
    expect(told).toEqual([SAVE_FAILED_HINT])
  })
})
