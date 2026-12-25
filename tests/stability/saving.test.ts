import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { deserialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { begunWith, noteBegun } from '../../src/save/begun'
import { commitSave, memorySaveStore, memoryStorage, openSaveStore, readIndex, type SaveStore } from '../../src/save/db'
import type { SaveRecord, StoredRecord } from '../../src/save/format'
import { packRecord, packSimState } from '../../src/save/packed'
import { SAVE_FAILED_HINT, SavePersistence } from '../../src/save/persist'
import { SAVE_RETELL_MS } from '../../src/save/save.constants'

const globals = globalThis as unknown as Record<string, unknown>
const FIXTURE = new URL('../fixtures/save-seed2.600.v8.gz', import.meta.url).pathname

const fixture = (): SaveRecord => deserialize(gunzipSync(readFileSync(FIXTURE))) as SaveRecord

function pageOf(store: SaveStore, told: string[], replaces?: string): SavePersistence {
  const record = fixture()
  return new SavePersistence({
    seed: record.seed,
    options: record.options,
    mode: 'explore',
    store,
    resumed: null,
    replaces,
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

async function autosave(page: SavePersistence, steps = 1): Promise<void> {
  page.onSave({ packed: packSimState({ snapshot: {}, host: {} } as never), steps, time: 1, epochTime: 1 } as never)
  await new Promise((resolve) => setTimeout(resolve, 0))
}

function failingStore(): SaveStore & { broken: boolean } {
  const inner = memorySaveStore()
  const store = {
    ...inner,
    broken: true,
    put(record: StoredRecord) {
      return store.broken ? Promise.reject(new Error('quota')) : inner.put(record)
    },
  }
  return store
}

beforeEach(() => void (globals.window = { localStorage: memoryStorage(), sessionStorage: memoryStorage() }))
afterEach(() => void delete globals.window)

test('a new universe takes the place given up for it once, then its own at every save', async () => {
  const store = memorySaveStore()
  const kept = fixture()
  for (const key of ['a', 'b', 'c']) {
    await commitSave(store, window.localStorage, packRecord({ ...kept, key, savedAt: 1 }))
  }
  const told: string[] = []
  const page = pageOf(store, told, 'b')
  noteBegun({ seed: kept.seed, mode: 'explore', replaces: 'b' })
  await autosave(page, 1)
  expect(begunWith(kept.seed)).toBeNull()
  await autosave(page, 2)
  await autosave(page, 3)
  expect(told).toEqual([])
  expect(page.status()).toContain('saved')
  expect(readIndex(window.localStorage).map(({ key }) => key).sort()).toEqual([kept.key, 'a', 'c'].sort())
  expect((await store.get(kept.key))?.steps).toBe(3)
})

describe('a save that fails', () => {
  test('is told again after a save went through in between', async () => {
    const told: string[] = []
    const store = failingStore()
    const page = pageOf(store, told)
    await autosave(page)
    await autosave(page)
    expect(told).toEqual([SAVE_FAILED_HINT])
    store.broken = false
    await autosave(page)
    store.broken = true
    await autosave(page)
    expect(told).toEqual([SAVE_FAILED_HINT, SAVE_FAILED_HINT])
  })

  test('is told again every few minutes while it goes on failing', async () => {
    const told: string[] = []
    const page = pageOf(failingStore(), told)
    const clock = spyOn(Date, 'now')
    let now = 1_000_000
    clock.mockImplementation(() => now)
    try {
      await autosave(page)
      now += SAVE_RETELL_MS - 1
      await autosave(page)
      expect(told.length).toBe(1)
      now += 1
      await autosave(page)
      expect(told.length).toBe(2)
    } finally {
      clock.mockRestore()
    }
  })
})

interface FakeDb {
  closed: boolean
  onversionchange: (() => void) | null
  onclose: (() => void) | null
  close(): void
  transaction(): unknown
}

function fakeFactory(): { factory: IDBFactory; made: FakeDb[] } {
  const rows = new Map<string, unknown>()
  const made: FakeDb[] = []
  const database = (): FakeDb => {
    const db: FakeDb = {
      closed: false,
      onversionchange: null,
      onclose: null,
      close() {
        db.closed = true
      },
      transaction() {
        if (db.closed) {
          throw new DOMException('The database connection is closing.', 'InvalidStateError')
        }
        const transaction: { oncomplete?: () => void; objectStore: () => unknown } = {
          objectStore: () => ({
            put: (record: { key: string }) => {
              rows.set(record.key, record)
              return { result: record.key }
            },
            get: (key: string) => ({ result: rows.get(key) }),
          }),
        }
        queueMicrotask(() => transaction.oncomplete?.())
        return transaction
      },
    }
    made.push(db)
    return db
  }
  const factory = {
    open() {
      const request: { result?: FakeDb; onsuccess?: () => void } = {}
      queueMicrotask(() => {
        request.result = database()
        request.onsuccess?.()
      })
      return request
    },
  }
  return { factory: factory as unknown as IDBFactory, made }
}

const row = { key: 'k', format: 0 } as unknown as StoredRecord

describe('a database connection that ends', () => {
  test('another tab that needs a newer database is not held back', async () => {
    const { factory, made } = fakeFactory()
    await openSaveStore(factory)
    made[0].onversionchange?.()
    expect(made[0].closed).toBe(true)
  })

  test('the next save opens it again after the browser closed it', async () => {
    const { factory, made } = fakeFactory()
    const store = (await openSaveStore(factory))!
    await store.put(row)
    made[0].closed = true
    made[0].onclose?.()
    await store.put(row)
    expect(made.length).toBe(2)
    expect((await store.get('k'))?.key).toBe('k')
    expect(made.length).toBe(2)
  })

  test('a connection found closed before the browser said so is opened again', async () => {
    const { factory, made } = fakeFactory()
    const store = (await openSaveStore(factory))!
    made[0].closed = true
    await store.put(row)
    expect(made.length).toBe(2)
  })
})
