import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { deserialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { commitSave, KEEP_UNIVERSES, memorySaveStore, memoryStorage, type SaveStore } from '../src/save/db'
import { universeKey, type SaveRecord } from '../src/save/format'
import { packRecord, packSimState } from '../src/save/packed'
import { SavePersistence } from '../src/save/persist'
import { openOverSaves } from '../src/save/universeIO'
import { writeUniverseFile } from '../src/save/universeFile'

const FIXTURE = new URL('./fixtures/save-seed2.600.v8.gz', import.meta.url).pathname

const globals = globalThis as unknown as Record<string, unknown>

beforeEach(() => void (globals.window = { localStorage: memoryStorage() }))
afterEach(() => void delete globals.window)

function fixtureRecord(): SaveRecord {
  return deserialize(gunzipSync(readFileSync(FIXTURE))) as SaveRecord
}

function pageOf(record: SaveRecord, store: SaveStore, more: Partial<ConstructorParameters<typeof SavePersistence>[0]> = {}): SavePersistence {
  return new SavePersistence({
    seed: record.seed,
    options: record.options,
    mode: 'explore',
    store,
    resumed: null,
    readAutosave: () => true,
    writeAutosave: () => {
      throw new Error('the player’s autosave setting is not touched')
    },
    setWorkerAutosave: () => {},
    requestSave: () => {},
    latest: () => ({ count: 0, kind: [], id: [] }) as never,
    peekFeed: () => [],
    pieces: () => record.page,
    isHabitable: () => false,
    yourStars: () => 0,
    galaxyCount: () => 0,
    observeNames: () => {},
    notify: () => {},
    flashSaved: () => {},
    ...more,
  })
}

async function stepsAfterAutosave(persist: SavePersistence, store: SaveStore, key: string): Promise<number | undefined> {
  persist.onSave({ packed: packSimState({ snapshot: {}, host: {} } as never), steps: 999999, time: 1, epochTime: 1 } as never)
  await new Promise((resolve) => setTimeout(resolve, 0))
  return (await store.get(key))?.steps
}

describe('an autosave while a file is opened', () => {
  test('does not overwrite the opened file of the same universe', async () => {
    const record = fixtureRecord()
    const store = memorySaveStore()
    const persist = pageOf(record, store)
    const key = universeKey(record.seed, record.options)
    const result = await openOverSaves(await writeUniverseFile(record), persist, memoryStorage())
    expect(result.ok).toBe(true)
    expect(await stepsAfterAutosave(persist, store, key)).toBe(record.steps)
  })

  test('already being written does not land on top of the opened file', async () => {
    const record = fixtureRecord()
    const inner = memorySaveStore()
    let release = (): void => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let puts = 0
    const store: SaveStore = {
      ...inner,
      put: async (saved) => {
        if (puts++ === 0) {
          await gate
        }
        await inner.put(saved)
      },
    }
    const persist = pageOf(record, store)
    persist.onSave({ packed: packSimState({ snapshot: {}, host: {} } as never), steps: 999999, time: 1, epochTime: 1 } as never)
    const opened = openOverSaves(await writeUniverseFile(record), persist, memoryStorage())
    await new Promise((resolve) => setTimeout(resolve, 50))
    release()
    expect((await opened).ok).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect((await store.get(universeKey(record.seed, record.options)))?.steps).toBe(record.steps)
  })

  test('goes on when opening the file throws', async () => {
    const record = fixtureRecord()
    const store = memorySaveStore()
    const storage = memoryStorage()
    for (let at = 0; at < KEEP_UNIVERSES; at++) {
      await commitSave(store, storage, packRecord({ ...record, key: `other-${at}`, savedAt: at }))
    }
    const persist = pageOf(record, store)
    const asked = openOverSaves(await writeUniverseFile(record), persist, storage, () => Promise.reject(new Error('the question failed')))
    await expect(asked).rejects.toThrow('the question failed')
    expect(await stepsAfterAutosave(persist, store, universeKey(record.seed, record.options))).toBe(999999)
  })

  test('goes on when the file could not be opened', async () => {
    const record = fixtureRecord()
    const store = memorySaveStore()
    const persist = pageOf(record, store)
    const result = await openOverSaves(new Uint8Array([1, 2, 3]), persist, memoryStorage())
    expect(result.ok).toBe(false)
    expect(await stepsAfterAutosave(persist, store, universeKey(record.seed, record.options))).toBe(999999)
  })

  test('makes up for the saves it missed once the hold ends without a file', async () => {
    const record = fixtureRecord()
    let asked = 0
    const persist = pageOf(record, memorySaveStore(), { requestSave: () => asked++ })
    await openOverSaves(new Uint8Array([1, 2, 3]), persist, memoryStorage())
    expect(asked).toBe(1)
    await openOverSaves(await writeUniverseFile(record), persist, memoryStorage())
    expect(asked).toBe(1)
  })

  test('is waited for even when a later one is done first', async () => {
    const record = fixtureRecord()
    const inner = memorySaveStore()
    let release = (): void => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let puts = 0
    const store: SaveStore = { ...inner, put: (saved) => (puts++ === 0 ? gate.then(() => inner.put(saved)) : inner.put(saved)) }
    const persist = pageOf(record, store)
    for (let at = 0; at < 2; at++) {
      persist.onSave({ packed: packSimState({ snapshot: {}, host: {} } as never), steps: 999999, time: 1, epochTime: 1 } as never)
    }
    let free = false
    const done = persist.hold(true).then(() => {
      free = true
    })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(free).toBe(false)
    release()
    await done
    expect(free).toBe(true)
  })

  test('that trips over its own message does not keep a later file out', async () => {
    const record = fixtureRecord()
    const persist = pageOf(record, memorySaveStore(), {
      flashSaved: () => {
        throw new Error('no place to show it')
      },
    })
    persist.onSave({ packed: packSimState({ snapshot: {}, host: {} } as never), steps: 999999, time: 1, epochTime: 1 } as never)
    expect((await openOverSaves(await writeUniverseFile(record), persist, memoryStorage())).ok).toBe(true)
  })
})
