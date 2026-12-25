import { describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { deserialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { entryOf, type SaveRecord } from '../src/save/format'
import { packRecord } from '../src/save/packed'
import { memorySaveStore, memoryStorage, readIndex, writeIndex } from '../src/save/db'
import { begunWith, noteBegun } from '../src/save/begun'
import { openUniverseBytes } from '../src/save/universeIO'
import { writeUniverseFile } from '../src/save/universeFile'
import { replaceView } from '../src/ui/replacePanel'
import { formatYears, yearsOf } from '../src/ui/timeScale'

const FIXTURE = new URL('./fixtures/save-seed2.600.v8.gz', import.meta.url).pathname

function fixtureRecord(): SaveRecord {
  return deserialize(gunzipSync(readFileSync(FIXTURE))) as SaveRecord
}

const SUMMARY = { simTime: 0, epochTime: 1000, stars: 1234, galaxies: 2, habitable: 0, yourStars: 0, heading: '' }

describe('the replace panel text and choices', () => {
  test('names the universe that would be removed, with its age and star count', () => {
    const view = replaceView({ seed: 42, summary: SUMMARY })
    expect(view.heading).toBe('Make room for this universe?')
    expect(view.lines[0]).toContain('seed 42')
    expect(view.lines[1]).toContain('1,234 stars')
    expect(view.lines[1]).toContain(`${formatYears(yearsOf(SUMMARY.epochTime)).toLowerCase()} old`)
    expect(view.open).toBe('Open')
    expect(view.cancel).toBe('Cancel')
  })

  test('a single star is not pluralised', () => {
    expect(replaceView({ seed: 7, summary: { ...SUMMARY, stars: 1 } }).lines[1]).toContain('1 star.')
  })
})

describe('opening a file when three universes are stored', () => {
  async function storedThree(): Promise<{ store: ReturnType<typeof memorySaveStore>; storage: ReturnType<typeof memoryStorage>; record: SaveRecord }> {
    const record = fixtureRecord()
    const storage = memoryStorage()
    const store = memorySaveStore()
    const entries = [1, 2, 3].map((i) => ({ ...entryOf(record), key: `saved-${i}`, seed: 100 + i, savedAt: 1000 * i }))
    writeIndex(storage, entries)
    for (const entry of entries) {
      await store.put(packRecord({ ...record, ...entry }))
    }
    return { store, storage, record }
  }

  test('asks with the oldest universe, and Cancel keeps everything', async () => {
    const { store, storage, record } = await storedThree()
    const asked: number[] = []
    const bytes = await writeUniverseFile(record)
    const result = await openUniverseBytes(bytes, store, storage, async (oldest) => {
      asked.push(oldest.seed)
      return false
    })
    expect(asked).toEqual([101])
    expect(result).toEqual({ ok: false, message: 'Nothing was opened · seed 101 stays saved' })
    expect(readIndex(storage).map((e) => e.seed).sort((a, b) => a - b)).toEqual([101, 102, 103])
  })

  test('Open replaces the oldest universe with the file', async () => {
    const { store, storage, record } = await storedThree()
    const bytes = await writeUniverseFile(record)
    const result = await openUniverseBytes(bytes, store, storage, async () => true)
    expect(result).toEqual({ ok: true, seed: record.seed })
    expect(readIndex(storage).map((e) => e.seed).sort((a, b) => a - b)).toEqual([102, 103, record.seed].sort((a, b) => a - b))
  })

  test('a reload goes on with the opened file, not with a universe begun before it', async () => {
    const { store, storage, record } = await storedThree()
    const globals = globalThis as unknown as Record<string, unknown>
    globals.window = { sessionStorage: memoryStorage() }
    try {
      noteBegun({ seed: record.seed, mode: 'story' })
      await openUniverseBytes(await writeUniverseFile(record), store, storage, async () => false)
      expect(begunWith(record.seed)?.mode).toBe('story')
      await openUniverseBytes(await writeUniverseFile(record), store, storage, async () => true)
      expect(begunWith(record.seed)).toBeNull()
    } finally {
      delete globals.window
    }
  })

  test('a file of a universe that is kept at another moment asks before it takes its place', async () => {
    const { store, storage, record } = await storedThree()
    await openUniverseBytes(await writeUniverseFile(record), store, storage, async () => true)
    const earlier = await writeUniverseFile({ ...record, steps: record.steps - 100 })
    const asked: [number, boolean][] = []
    const ask = (answer: boolean) => async ({ seed }: { seed: number }, same: boolean) => {
      asked.push([seed, same])
      return answer
    }
    expect((await openUniverseBytes(earlier, store, storage, ask(false))).ok).toBe(false)
    expect((await store.get(record.key))?.steps).toBe(record.steps)
    expect((await openUniverseBytes(earlier, store, storage, ask(true))).ok).toBe(true)
    expect((await store.get(record.key))?.steps).toBe(record.steps - 100)
    expect(asked).toEqual([[record.seed, true], [record.seed, true]])
    expect(readIndex(storage)).toHaveLength(3)
  })
})
