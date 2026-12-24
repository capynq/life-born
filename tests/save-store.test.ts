import { describe, expect, test } from 'bun:test'
import type { Snapshot } from '../src/engine/snapshot'
import { commitSave, memorySaveStore, memoryStorage, openSaveStore, readIndex, KEEP_UNIVERSES } from '../src/save/db'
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
      away: { sinceSimTime: 0, starsBorn: 0, supernovae: 0, starsLost: 0, holeMerges: 0, novae: 0 },
      lastSeen: { steps: 9000, simTime: 300, wallMs: 0 },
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

  test('the index keeps the three newest universes', async () => {
    const store = memorySaveStore()
    const storage = memoryStorage()
    const records = [recordFor(1, 1), recordFor(2, 2), recordFor(3, 3), recordFor(4, 4)]
    for (const record of records) {
      await commitSave(store, storage, packRecord(record))
    }
    expect(KEEP_UNIVERSES).toBe(3)
    const index = readIndex(storage)
    expect(index.map((entry) => entry.seed)).toEqual([4, 3, 2])
    expect(await store.get(records[0].key)).toBeUndefined()
    expect(await store.get(records[3].key)).toBeDefined()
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
