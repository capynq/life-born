import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { findCradle } from '../src/features/acts/cradle'
import { CRADLE, CRADLE_STAGE } from '../src/features/acts/cradle.constants'
import { begunWith, forgetBegun } from '../src/save/begun'
import { configUniverseDefaults } from '../src/save/boot'
import { memoryStorage } from '../src/save/db'
import { seek } from '../src/story/ready/begins'
import { putMade, readMade, takePacked } from '../src/story/ready/madeStore'
import { Maker } from '../src/story/ready/maker'
import { MADE_DB, PLAYED_KEY, SHELF } from '../src/story/ready/ready.constants'
import { playedSeeds, takeMade, type ShelfIndex } from '../src/story/ready/shelf'
import { foundIn } from '../src/story/start/wait/foundIn'
import { BAR } from '../src/story/start/wait/loading.constants'
import { Loading, shareAt } from '../src/story/start/wait/loading'
import { SimHost } from '../src/worker/simHost'
import { fakeIdb } from './helpers/fakeIdb'

const shelfDir = join(import.meta.dir, '..', 'public', SHELF.folder)
const fileOf = (name: string): Uint8Array => new Uint8Array(readFileSync(join(shelfDir, name)))
const index = JSON.parse(readFileSync(join(shelfDir, SHELF.index), 'utf8')) as ShelfIndex
const whole = (path: string): Response => new Response(path === SHELF.index ? JSON.stringify(index) : (fileOf(path).slice().buffer as ArrayBuffer))
const later = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

class FakeWorker {
  static made: FakeWorker[] = []
  readonly posted: { kind: string }[] = []
  terminated = false
  private readonly heard = new Map<string, () => void>()
  constructor() {
    FakeWorker.made.push(this)
  }
  addEventListener(type: string, listener: () => void): void {
    this.heard.set(type, listener)
  }
  postMessage(message: { kind: string }): void {
    this.posted.push(message)
  }
  terminate(): void {
    this.terminated = true
  }
  say(type: 'message' | 'error'): void {
    this.heard.get(type)?.()
  }
}

let idb = fakeIdb()
let served: (path: string) => Promise<Response> = (path) => Promise.resolve(whole(path))
const local = memoryStorage()
const NAMES = ['fetch', 'localStorage', 'location', 'window', 'document', 'indexedDB', 'Worker'] as const
const were = NAMES.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const)
const put = (name: string, value: unknown): void => void Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })

beforeAll(() => {
  put('localStorage', local)
  put('location', { search: '' })
  put('window', { sessionStorage: memoryStorage() })
  put('document', { hidden: false, addEventListener: () => undefined })
  put('Worker', FakeWorker)
  put('fetch', (url: string) => served(String(url).split(`${SHELF.folder}/`)[1]))
})
beforeEach(() => {
  idb = fakeIdb()
  put('indexedDB', idb.factory)
  served = (path) => Promise.resolve(whole(path))
  local.removeItem(PLAYED_KEY)
  forgetBegun()
  FakeWorker.made = []
})
afterAll(() => {
  for (const [name, was] of were) {
    Reflect.deleteProperty(globalThis, name)
    if (was !== undefined) {
      Object.defineProperty(globalThis, name, was)
    }
  }
})

const env = { store: null, mode: 'story' as const, notice: null }
const short = { most: 40, pressed: 10 }
const own = index.universes[0]

describe('the universe kept for the next Story', () => {
  test('goes to one of two that ask at once', async () => {
    await putMade(new Uint8Array([1, 2]))
    const got = await Promise.all([takePacked(), takePacked()])
    expect(got.filter((one) => one !== undefined)).toEqual([new Uint8Array([1, 2])])
    expect(await readMade()).toBeUndefined()
  })

  test('stays when the answer comes too late, and is taken when it does not', async () => {
    await putMade(fileOf(own.file))
    served = () => Promise.resolve(new Response(null, { status: 404 }))
    expect(await takeMade([], () => true)).toBeNull()
    expect(idb.data.has(MADE_DB.key)).toBe(true)
    expect((await takeMade([]))?.seed).toBe(own.seed)
    expect(idb.data.has(MADE_DB.key)).toBe(false)
  })
})

describe('a ready universe that does not come', () => {
  test('is given up for a young one, and its late coming takes and notes nothing', async () => {
    let come = (): void => undefined
    served = (path) => new Promise((done) => (come = () => done(whole(path))))
    const sought = seek(12, configUniverseDefaults(), env, short)
    await later(15)
    expect(sought.begins).toBeUndefined()
    await later(60)
    const instead = { seed: 12, made: null, early: true }
    expect(sought.begins).toEqual(instead)
    come()
    served = (path) => Promise.resolve(whole(path))
    await later(100)
    expect(sought.begins).toEqual(instead)
    expect(playedSeeds()).toEqual([])
    expect(index.universes.some((one) => begunWith(one.seed) !== null)).toBe(false)
  })

  test('is waited for less once she has pressed', async () => {
    served = () => new Promise(() => undefined)
    const sought = seek(12, configUniverseDefaults(), env, { most: 60_000, pressed: 10 })
    sought.hurry()
    await later(40)
    expect(sought.begins?.early).toBe(true)
  })

  test('one that comes in time is noted and stands', async () => {
    const sought = seek(12, configUniverseDefaults(), env, { most: 2000, pressed: 1000 })
    for (let k = 0; k < 200 && sought.begins === undefined; k++) {
      await later(10)
    }
    const { seed, early } = sought.begins!
    expect([early, begunWith(seed)?.mode, playedSeeds()]).toEqual([false, 'story', [seed]])
  })
})

describe('the maker of the next universe', () => {
  const settled = async (maker: Maker): Promise<void> => {
    maker.step(true, false)
    await later(100)
    maker.step(true, false)
  }

  test.each(['message', 'error'] as const)('ends its worker on a %s, and starts no other', async (type) => {
    const maker = new Maker()
    await settled(maker)
    expect(FakeWorker.made.map((w) => w.posted[0].kind)).toEqual(['make'])
    FakeWorker.made[0].say(type)
    expect(FakeWorker.made[0].terminated).toBe(true)
    await settled(maker)
    expect(FakeWorker.made.length).toBe(1)
  })

  test('starts none while one is kept, or where there is no store', async () => {
    await putMade(fileOf(own.file))
    await settled(new Maker())
    idb.broken = true
    await settled(new Maker())
    expect(FakeWorker.made.length).toBe(0)
  })
})

describe('one who cannot wait, in a universe with no living world yet', () => {
  test('takes a rock at the first look', () => {
    const seed = 1
    const { scale, voidContrast, spin, fate } = configUniverseDefaults()
    const host = new SimHost({ seed, threads: 0, world: { scale, voidContrast }, spin: spin ?? undefined, fate })
    host.handle({ type: 'command', command: { type: 'bang' } })
    host.handle({ type: 'setPace', scale: 1, now: true })
    host.handle({ type: 'runTo', year: CRADLE.earlyFrom })
    do {
      host.advance(1000, 50)
      host.drainNews()
    } while (!host.tempo.holding)
    const frame = host.snapshot(0).frame
    expect(findCradle(frame, seed)).toBeNull()
    const found = foundIn(frame, seed, true)!
    expect(found.cradle.stage).toBe(CRADLE_STAGE.anyWorld)
    expect(found.facts.planets.find((p) => p.slot === found.cradle.wet)?.spec.composition).toBe('rocky')
  }, 120_000)

  test('has a bar that is as far by then as any other has at its first look', () => {
    expect(shareAt(CRADLE.earlyFrom, CRADLE.earlyFrom)).toBeCloseTo(BAR.pace)
    /* The words are cut with a font, which there is none of here. */
    put('document', undefined)
    const loading = new Loading(CRADLE.earlyFrom)
    for (let k = 0; k < 600; k++) {
      loading.step(0.02, (CRADLE.earlyFrom * Math.min(k, 500)) / 500, false)
    }
    expect(loading.share).toBeCloseTo(BAR.pace, 1)
  })
})
