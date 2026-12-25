import { describe, expect, test } from 'bun:test'
import type { Snapshot } from '../src/engine/snapshot'
import { commitSave, memorySaveStore, memoryStorage, openSaveStore, readIndex, writeIndex, KEEP_UNIVERSES } from '../src/save/db'
import { RULES_VERSION, SAVE_FORMAT, universeKey, type SaveRecord, type UniverseOptions } from '../src/save/format'
import { packRecord } from '../src/save/packed'
import { FeedLog } from '../src/ui/feedPolicy'
import { Milestones } from '../src/ui/milestones'
import { RogueCauses } from '../src/ui/rogueCauses'
import { ToastPolicy } from '../src/ui/toastPolicy'
import { GalaxyTracker } from '../src/galaxies/tracker'
import { GalaxyChronicle } from '../src/galaxies/chronicle'
import { LateBeats } from '../src/ui/lateBeats'
import { LateEras } from '../src/ui/lateEras'

const OPTIONS: UniverseOptions = {
  scale: 1.5,
  voidContrast: 0.08,
  spin: null,
  fate: 'lambda',
}

function recordFor(seed: number, savedAt: number): SaveRecord {
  const snapshot = {
    version: 1,
    seed,
    bodies: {
      count: 3,
      nextId: 3,
      arrays: { x: Float64Array.from([1.5, -2.25, 3]), id: Uint32Array.from([1, 2, 3]) },
    },
  } as unknown as Snapshot
  return {
    key: universeKey(seed, OPTIONS),
    seed,
    options: OPTIONS,
    mode: 'explore',
    savedAt,
    steps: 9000,
    format: SAVE_FORMAT,
    rules: RULES_VERSION,
    fingerprint: 'fingerprint',
    summary: { simTime: 300, epochTime: 300, stars: 10, galaxies: 1, habitable: 0, yourStars: 0, heading: 'h' },
    snapshot,
    host: { jetLastAt: [[7, 2.5]] },
    page: {
      names: { v: 1, records: [], retired: [], recent: [], everGiven: [], bornCount: 0, shortUsed: 0, endings: [], moved: [], used: [] },
      feed: new FeedLog().exportState(),
      pendingFeed: [],
      galaxies: new GalaxyTracker(seed).exportState(),
      milestones: new Milestones(() => undefined).exportState(),
      toasts: new ToastPolicy().exportState(),
      rogueCauses: new RogueCauses().exportState(),
      chronicle: new GalaxyChronicle().toJSON(),
      heartTitles: [],
      haloPairs: [],
      lateStory: { eras: new LateEras().exportState(), births: 0, worldSeen: false, light: 1, lightAtWaning: null, lastTime: null, beats: new LateBeats().exportState() },
      outsideZone: [],
      view: { x: 0, y: 0, zoom: 1, speed: 1, selectedBody: null, following: false },
    },
  }
}

describe('save store', () => {
  test('put then get round-trips typed arrays', async () => {
    const store = memorySaveStore()
    const record = recordFor(2, 100)
    await store.put(packRecord(record))
    const found = await store.get(record.key)
    expect(found).toBeDefined()
    const bodies = found!.snapshot.bodies
    expect(bodies.arrays.x).toBeInstanceOf(Float64Array)
    expect(Array.from(bodies.arrays.x as Float64Array)).toEqual([1.5, -2.25, 3])
    expect(Array.from(bodies.arrays.id as Uint32Array)).toEqual([1, 2, 3])
    expect(found!.host.jetLastAt).toEqual([[7, 2.5]])
    expect(await store.get('missing')).toBeUndefined()
  })

  describe('with three universes kept', () => {
    async function three() {
      const store = memorySaveStore()
      const storage = memoryStorage()
      for (const seed of [1, 2, 3]) {
        expect((await commitSave(store, storage, packRecord(recordFor(seed, seed)))).stored).toBe(true)
      }
      const seeds = (): number[] => readIndex(storage).map(({ seed }) => seed)
      const has = async (seed: number): Promise<boolean> => (await store.get(universeKey(seed, OPTIONS))) !== undefined
      return { store, storage, seeds, has }
    }

    test('a fourth costs none that nobody gave up', async () => {
      const { store, storage, seeds, has } = await three()
      expect(KEEP_UNIVERSES).toBe(3)
      for (const replaces of [undefined, 'one that is not kept']) {
        expect(await commitSave(store, storage, packRecord(recordFor(4, 4)), replaces)).toEqual({ stored: false, orphaned: 0 })
      }
      expect(seeds()).toEqual([3, 2, 1])
      expect([await has(1), await has(4)]).toEqual([true, false])
    })

    test('the one that was given up goes, by its key and not by its age', async () => {
      const { store, storage, seeds, has } = await three()
      expect((await commitSave(store, storage, packRecord(recordFor(4, 4)), universeKey(2, OPTIONS))).stored).toBe(true)
      expect(seeds()).toEqual([4, 3, 1])
      expect([await has(1), await has(2), await has(4)]).toEqual([true, false, true])
    })

    test('a save that fails, in the store or on the list, costs none of the three', async () => {
      const full = (): never => {
        throw new Error('quota')
      }
      const given = universeKey(2, OPTIONS)
      const { store, storage, seeds, has } = await three()
      const four = packRecord(recordFor(4, 4))
      expect(commitSave({ ...store, put: async () => full() }, storage, four, given)).rejects.toThrow('quota')
      expect(commitSave(store, { ...storage, setItem: full }, four, given)).rejects.toThrow()
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(seeds()).toEqual([3, 2, 1])
      expect(await Promise.all([1, 2, 3, 4].map(has))).toEqual([true, true, true, false])
    })

    test('a list that cannot be written does not take back a universe that is on it', async () => {
      const { store, storage } = await three()
      const later = packRecord({ ...recordFor(2, 9), steps: 9999 })
      const shut = { ...storage, setItem: () => {
        throw new Error('quota')
      } }
      expect(await commitSave(store, shut, later, later.key)).toEqual({ stored: true, orphaned: 0 })
      expect((await store.get(later.key))?.steps).toBe(9999)
    })

    test('room that another page took meanwhile is not taken back', async () => {
      const { store, storage, seeds, has } = await three()
      const [gone, ...left] = readIndex(storage)
      writeIndex(storage, left)
      const slow = { ...store, put: async (record: Parameters<typeof store.put>[0]) => {
        await store.put(record)
        writeIndex(storage, [gone, ...left])
      } }
      expect(await commitSave(slow, storage, packRecord(recordFor(4, 4)))).toEqual({ stored: false, orphaned: 0 })
      expect(seeds()).toEqual([3, 2, 1])
      expect(await Promise.all([1, 2, 3, 4].map(has))).toEqual([true, true, true, false])
    })

    test('a universe is written over only by itself', async () => {
      const { store, storage } = await three()
      const later = packRecord({ ...recordFor(2, 9), steps: 9999 })
      expect((await commitSave(store, storage, later)).stored).toBe(false)
      expect((await store.get(later.key))?.steps).toBe(9000)
      expect((await commitSave(store, storage, later, later.key)).stored).toBe(true)
      expect((await store.get(later.key))?.steps).toBe(9999)
      expect(readIndex(storage)).toHaveLength(3)
    })
  })

  test('a blocked IndexedDB resolves to null', async () => {
    const blocked = {
      open() {
        const request: { onblocked?: (event: Event) => void } = {}
        queueMicrotask(() => request.onblocked?.(new Event('blocked')))
        return request
      },
    }
    expect(await openSaveStore(blocked as unknown as IDBFactory)).toBeNull()
    expect(await openSaveStore(undefined)).toBeNull()
  })
})
