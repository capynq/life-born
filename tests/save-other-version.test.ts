import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { deserialize } from 'node:v8'
import { gunzipSync } from 'node:zlib'
import { configUniverseDefaults, type BootPlan, type KeptState, type MenuChoice, type MenuOffer } from '../src/save/boot'
import * as db from '../src/save/db'
import { forgetBegun, noteBegun } from '../src/save/begun'
import { memorySaveStore, memoryStorage, readIndex, writeIndex, type KeyValueStorage } from '../src/save/db'
import { entryOf, isCurrentSave, RULES_VERSION, SAVE_FORMAT, SIM_FINGERPRINT, universeKey, type SaveIndexEntry, type SaveRecord } from '../src/save/format'
import { packRecord } from '../src/save/packed'
import { rememberResumeFailure, takeResumeFailure } from '../src/save/persist'
import { startClient } from '../src/app/clientBoot'
import { SimClient } from '../src/worker/client'
import { bootSaves, type StartEnv } from '../src/save/startup'

const globals = globalThis as unknown as Record<string, unknown>
const DEFAULTS = configUniverseDefaults()

function entry(change: Partial<SaveIndexEntry> = {}): SaveIndexEntry {
  return {
    key: universeKey(2, DEFAULTS),
    seed: 2,
    options: DEFAULTS,
    mode: 'explore',
    savedAt: 5,
    steps: 9000,
    format: SAVE_FORMAT,
    rules: RULES_VERSION,
    fingerprint: SIM_FINGERPRINT,
    summary: { simTime: 300, epochTime: 300, stars: 10, galaxies: 1, habitable: 0, yourStars: 0, heading: 'h' },
    ...change,
  }
}

interface Opened {
  local: KeyValueStorage
  /* The menu, when it was shown. */
  offer: MenuOffer | null
  states: KeptState['kind'][]
  /* What began: at once, or by choosing a new universe in the menu. */
  plan: BootPlan
  env: StartEnv
}

interface Page {
  session?: KeyValueStorage
  /* What the store holds. */
  records?: readonly SaveRecord[]
  choose?: (offer: MenuOffer) => MenuChoice | Promise<MenuChoice>
}

async function open(search: string, saved: readonly SaveIndexEntry[], { session = memoryStorage(), records = [], choose = () => ({ kind: 'new', mode: 'explore' }) }: Page = {}): Promise<Opened> {
  const local = memoryStorage()
  writeIndex(local, [...saved])
  globals.window = { localStorage: local, sessionStorage: session }
  globals.location = { search }
  const store = memorySaveStore()
  await Promise.all(records.map((record) => store.put(packRecord(record))))
  const opening = spyOn(db, 'openSaveStore').mockResolvedValue(store)
  let offer: MenuOffer | null = null
  let states: KeptState['kind'][] = []
  let started: [BootPlan, StartEnv] | null = null
  await bootSaves(
    (plan, env) => void (started = [plan, env]),
    async (shown) => {
      offer = shown
      states = (await Promise.all(shown.kept.map(({ read }) => read()))).map(({ kind }) => kind)
      return choose(shown)
    },
  )
  opening.mockRestore()
  const [plan, env] = started as unknown as [BootPlan, StartEnv]
  return { local, offer, states, plan, env }
}

function wholeRecord(change: Partial<SaveRecord> = {}): SaveRecord {
  const record = deserialize(gunzipSync(readFileSync(new URL('./fixtures/save-seed2.600.v8.gz', import.meta.url).pathname))) as SaveRecord
  return { ...record, fingerprint: SIM_FINGERPRINT, ...change }
}

const three = (): SaveIndexEntry[] => [5, 6, 7].map((seed) => entry({ key: universeKey(seed, DEFAULTS), seed, savedAt: seed }))

const seedOf = (plan: BootPlan): number | null => (plan.kind === 'fresh' ? plan.seed : null)
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

afterEach(() => {
  delete globals.window
  delete globals.location
})

describe('when the menu comes first', () => {
  test('a bare page shows it with or without a save, and the choice reaches the game', async () => {
    const fresh = await open('', [])
    expect(fresh.offer?.kept).toEqual([])
    expect([seedOf(fresh.plan), fresh.env.mode]).toEqual([fresh.offer?.seed ?? null, 'explore'])
    expect((await open('', [entry()])).offer?.kept).toHaveLength(1)
  })

  test('the runs, the labs and a link to a universe of its own go straight in', async () => {
    for (const search of ['?resume=0', '?autobang=1', '?seed=2&resume=0&director=0', '?lab=bench', '?seed=3']) {
      const { offer, env } = await open(search, [entry()])
      expect([search, offer, env.mode]).toEqual([search, null, 'explore'])
    }
  })
})

describe('a save of another version', () => {
  const others: [string, Partial<SaveIndexEntry>][] = [
    ['older rules', { rules: RULES_VERSION - 1 }],
    ['newer rules', { rules: RULES_VERSION + 1 }],
    ['no rules field', { rules: undefined }],
    ['another save format', { format: SAVE_FORMAT + 1 }],
  ]

  for (const [name, change] of others) {
    test(`${name}: the menu says so, a new universe has another seed, and the save stays listed as it was`, async () => {
      const saved = entry(change)
      expect(isCurrentSave(saved)).toBe(false)
      const { local, states, plan } = await open('?seed=2', [saved])
      expect(states).toEqual(['otherVersion'])
      expect(plan.kind).toBe('fresh')
      expect(seedOf(plan)).not.toBe(2)
      expect(readIndex(local)).toEqual([plain(saved)] as SaveIndexEntry[])
    })
  }

  test('it stands behind those that can go on', async () => {
    const { offer } = await open('', [entry({ rules: RULES_VERSION - 1, savedAt: 9 }), entry({ key: 'mine', savedAt: 5 })])
    expect(offer?.kept.map(({ entry: { savedAt } }) => savedAt)).toEqual([5, 9])
  })
})

test('a save of this version that cannot be read is told apart', async () => {
  expect((await open('', [entry()])).states).toEqual(['unreadable'])
})

describe('going on with a kept universe', () => {
  const kept = [wholeRecord({ key: 'first', savedAt: 9 }), wholeRecord({ key: 'second', savedAt: 4, mode: 'story' })]

  test('opens that very save, in the mode it was saved with', async () => {
    for (const [place, record] of kept.entries()) {
      const { states, plan, env } = await open('', kept.map(entryOf), {
        records: kept,
        choose: async (offer) => {
          const state = await offer.kept[place].read()
          return state.kind === 'ready' ? { kind: 'continue', mode: state.record.mode, record: state.record } : { kind: 'new', mode: 'explore' }
        },
      })
      expect(states).toEqual(['ready', 'ready'])
      expect([plan.kind === 'resume' && plan.record.key, env.mode, env.replaces]).toEqual([record.key, record.mode, undefined])
    }
  })

  test('each look finds the save as another page left it, or gone', async () => {
    const seen: unknown[] = []
    await open('', [entryOf(kept[0])], {
      records: [kept[0]],
      choose: async ({ kept: [{ read }] }) => {
        const store = await db.openSaveStore()
        await store?.put(packRecord({ ...kept[0], steps: 12345 }))
        const later = await read()
        seen.push(later.kind === 'ready' && later.record.steps)
        writeIndex(window.localStorage, [])
        seen.push((await read()).kind)
        return { kind: 'new', mode: 'explore' }
      },
    })
    expect(seen).toEqual([12345, 'gone'])
  })

  test('a save with a part missing cannot be read', async () => {
    const broken = wholeRecord({ page: { ...kept[0].page, names: undefined as never } })
    expect((await open('', [entryOf(broken)], { records: [broken] })).states).toEqual(['unreadable'])
  })
})

describe('a new universe', () => {
  test('takes the chosen mode and gives up only what was named', async () => {
    const { env, local } = await open('', three(), { choose: () => ({ kind: 'new', mode: 'story', replaces: 'x' }) })
    expect([env.mode, env.replaces]).toEqual(['story', 'x'])
    expect(readIndex(local)).toHaveLength(3)
  })

  test('once more from its beginning has the seed and the options of the old one', async () => {
    const old = entry({ seed: 77, options: { ...DEFAULTS, fate: 'crunch' }, mode: 'story' })
    const { plan, env } = await open('', [old], { choose: () => ({ kind: 'new', mode: 'story', replaces: old.key, again: old }) })
    expect(plan).toEqual({ kind: 'fresh', seed: 77, options: old.options })
    expect([env.mode, env.replaces]).toEqual(['story', old.key])
  })

  test('by a link asks first while three are kept, and begins that seed', async () => {
    const { offer, plan } = await open('?seed=3', three(), { choose: ({ kept }) => ({ kind: 'new', mode: 'explore', replaces: kept[2].entry.key }) })
    expect([offer?.asks, offer?.seed, seedOf(plan)]).toEqual(['explore', 3, 3])
    expect((await open('?seed=3', three().slice(1))).offer).toBeNull()
    expect((await open('', three())).offer?.asks).toBeNull()
  })

  test('goes on as it was chosen after a reload before its first save', async () => {
    const session = memoryStorage()
    const saved = three()
    globals.window = { sessionStorage: session }
    noteBegun({ seed: 3, mode: 'story', replaces: saved[1].key })
    const { offer, env } = await open('?seed=3', saved, { session })
    expect([offer, env.mode, env.replaces]).toEqual([null, 'story', saved[1].key])
    expect((await open('?seed=4', saved, { session })).offer?.asks).toBe('explore')
    forgetBegun()
    expect((await open('?seed=3', saved, { session })).offer?.asks).toBe('explore')
  })
})

describe('once more from its beginning, before its first save', () => {
  const old = entry({ key: universeKey(6, { ...DEFAULTS, fate: 'crunch' }), seed: 6, options: { ...DEFAULTS, fate: 'crunch' }, mode: 'story', savedAt: 6 })
  const saved = [entry({ key: 'x', seed: 8, savedAt: 8 }), old, entry({ key: 'y', seed: 7, savedAt: 7 })]

  test('a reload starts it again', async () => {
    const session = memoryStorage()
    await open('', saved, { session, choose: () => ({ kind: 'new', mode: 'story', replaces: old.key, again: old }) })
    const { offer, plan, env, local } = await open('?seed=6', saved, { session })
    expect([offer, plan, env.mode, env.replaces]).toEqual([null, { kind: 'fresh', seed: 6, options: old.options }, 'story', old.key])
    expect(readIndex(local)).toHaveLength(3)
  })

  test('not after going on with the kept one instead', async () => {
    const session = memoryStorage()
    await open('', saved, { session, choose: () => ({ kind: 'new', mode: 'story', replaces: old.key, again: old }) })
    await open('', saved, { session, choose: () => ({ kind: 'continue', mode: 'story', record: wholeRecord({ key: old.key }) }) })
    expect((await open('?seed=6', saved, { session })).offer?.kept[0].entry.key).toBe(old.key)
  })
})

test('after a universe the worker would not take, the menu comes back with that one marked and nothing lost, once', async () => {
  const records = [wholeRecord({ key: 'a', savedAt: 9 }), wholeRecord({ key: 'b', savedAt: 5 }), wholeRecord({ key: 'c', savedAt: 3 })]
  const saved = records.map(entryOf)
  const session = memoryStorage()
  globals.window = { sessionStorage: session }
  rememberResumeFailure({ key: 'c' })
  const first = await open('?seed=2', saved, { session, records })
  expect(first.states).toEqual(['ready', 'ready', 'refused'])
  expect(readIndex(first.local)).toEqual(plain(saved) as SaveIndexEntry[])
  expect((await open('?seed=2', saved, { session, records })).states).toEqual(['ready', 'ready', 'ready'])
})

test('the page notes which universe the worker would not take, and loads anew', () => {
  const page = { addEventListener: () => {} }
  let loads = 0
  globals.window = { ...page, sessionStorage: memoryStorage() }
  globals.document = page
  globals.location = { search: '', reload: () => void loads++ }
  const client = {} as SimClient
  const creating = spyOn(SimClient, 'create').mockReturnValue(client)
  const warning = spyOn(console, 'warn').mockImplementation(() => {})
  try {
    startClient(2, DEFAULTS, { kind: 'resume', record: wholeRecord({ key: 'that one' }) }, 0)
    client.onResumeFailed?.('it is broken')
    expect([takeResumeFailure(), loads]).toEqual([{ key: 'that one' }, 1])
  } finally {
    creating.mockRestore()
    warning.mockRestore()
    delete globals.document
  }
})
