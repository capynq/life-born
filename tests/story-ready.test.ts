import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { earlySearch } from '../src/features/acts/cradle'
import { CRADLE, CRADLE_STAGE } from '../src/features/acts/cradle.constants'
import { SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { lifeSlotNow } from '../src/features/life/impact'
import { configUniverseDefaults } from '../src/save/boot'
import { memoryStorage } from '../src/save/db'
import { RULES_VERSION, SAVE_FORMAT, universeKey } from '../src/save/format'
import { gunzipBytes, gzipBytes } from '../src/save/universeCodec'
import { beginsFor } from '../src/story/ready/begins'
import { packMade, unpackMade, type Made } from '../src/story/ready/pack'
import { MadeSeeker } from '../src/story/ready/madeSeeker'
import { MADE_AT_S, PLAYED_KEY, SHELF, UNPACKED_CAP } from '../src/story/ready/ready.constants'
import { nextOf, playedSeeds, takeMade, type ShelfIndex } from '../src/story/ready/shelf'
import type { Found } from '../src/story/start/cradle'
import { starFactsAt } from '../src/story/system/starFacts'
import { SimHost } from '../src/worker/simHost'
import { LAND_RUNG } from '../src/surface/lifeGate'
import { answerGround, openPage, storyAt, wakeStory } from './helpers/storyPage'
import { keptAt, standInPage, storyRig } from './helpers/storyRig'
import { openAge600 } from './helpers/storyStar'
import { Leap } from '../src/story/jump/leap'
import { MapScene } from '../src/story/map/mapScene'
import { Arrival } from '../src/story/start/arrival'

const AGAIN = 'make the ready universes again: bun scripts/make-universes.ts'
const shelfDir = join(import.meta.dir, '..', 'public', SHELF.folder)
const fileOf = (name: string): Uint8Array => new Uint8Array(readFileSync(join(shelfDir, name)))
const indexed = (): ShelfIndex => JSON.parse(readFileSync(join(shelfDir, SHELF.index), 'utf8')) as ShelfIndex

function resumed({ seed, state }: Made): SimHost {
  const { scale, voidContrast, spin, fate } = configUniverseDefaults()
  return new SimHost({ seed, threads: 0, world: { scale, voidContrast }, spin: spin ?? undefined, fate, resume: state })
}

/* The same file as other rules would have made it. */
async function ofOtherRules(packed: Uint8Array): Promise<Uint8Array> {
  const bytes = await gunzipBytes(packed, UNPACKED_CAP)
  const text = new TextDecoder('latin1').decode(bytes.subarray(0, 200))
  const at = text.indexOf(`"rules":${RULES_VERSION}`) + '"rules":'.length
  bytes.set(new TextEncoder().encode(String(RULES_VERSION - 1).padStart(String(RULES_VERSION).length, ' ')), at)
  return gzipBytes(bytes)
}

describe('the universes that come with the game', () => {
  test('are of these rules', () => {
    expect(existsSync(join(shelfDir, SHELF.index)), AGAIN).toBe(true)
    const { rules, format, universes } = indexed()
    expect([rules, format], AGAIN).toEqual([RULES_VERSION, SAVE_FORMAT])
    expect(universes.length, AGAIN).toBeGreaterThan(0)
  })

  test('each opens, goes on from where it was kept, and her star stands in it', async () => {
    for (const { seed, file, stage } of indexed().universes) {
      const made = (await unpackMade(fileOf(file)))!
      expect(made, AGAIN).not.toBeNull()
      expect([made.seed, made.cradle.stage]).toEqual([seed, stage])
      const host = resumed(made)
      const frame = host.snapshot(0).frame
      expect(frame.epoch).toBe('cosmos')
      const seeker = new MadeSeeker(made, () => Promise.resolve(null))
      expect(seeker.look(frame, MADE_AT_S - 0.1)).toBeNull()
      const found = seeker.look(frame, MADE_AT_S)
      expect(found?.facts.starId).toBe(made.cradle.hostId)
      expect(found?.facts.planets.map((p) => p.slot)).toContain(made.cradle.wet)
      expect(seeker.stop).toBe(-1)
    }
  })

  test('in each the life from his boots has the land green after his first sleep', async () => {
    const woken: number[] = []
    for (const { file } of indexed().universes) {
      const made = (await unpackMade(fileOf(file)))!
      const { hostId, sysId, wet } = made.cradle
      const host = resumed(made)
      const run = (s: number): void => {
        const until = host.region.epochTime() + s
        while (host.region.epochTime() < until) {
          host.region.step()
        }
        host.region.civ?.runTo(Infinity)
      }
      run(1)
      host.handle({ type: 'command', command: { type: 'act', kind: 'seed', sysId, slot: wet, cell: 4160, strength: 1 } })
      run(1 + CRADLE.sleep)
      const i = host.region.bodies.indexOf(hostId)
      const record = host.region.component<SystemRecord>(SYSTEM_COMPONENT).get(hostId)!
      woken.push(lifeSlotNow(host.region, i, record, wet).entry?.rung ?? -1)
    }
    expect(Math.min(...woken), AGAIN).toBeGreaterThanOrEqual(LAND_RUNG)
  }, 120000)

  test('one made by other rules is left alone', async () => {
    const [{ file }] = indexed().universes
    expect(await unpackMade(await ofOtherRules(fileOf(file)))).toBeNull()
  })

  test('a star that is not there after all is looked for as ever', async () => {
    const made = (await unpackMade(fileOf(indexed().universes[0].file)))!
    const seeker = new MadeSeeker({ seed: made.seed, cradle: { ...made.cradle, hostId: -7 } }, () => Promise.resolve(null))
    expect(seeker.look(resumed(made).snapshot(0).frame, MADE_AT_S)).toBeNull()
    seeker.look(resumed(made).snapshot(0).frame, MADE_AT_S + 0.1)
    expect(seeker.stop).toBeGreaterThan(0)
  })

  test('packed again, it is the same', async () => {
    const made = (await unpackMade(fileOf(indexed().universes[0].file)))!
    const again = (await unpackMade(await packMade(made)))!
    expect([again.seed, again.cradle, again.state.host]).toEqual([made.seed, made.cradle, made.state.host])
  })
})

describe('which one a new Story begins from', () => {
  const storage = memoryStorage()
  let served: (path: string) => Response = () => new Response(null, { status: 404 })
  const were = { fetch: globalThis.fetch, local: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), location: Object.getOwnPropertyDescriptor(globalThis, 'location') }
  const put = (name: string, value: unknown): void => void Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  beforeAll(() => {
    put('localStorage', storage)
    put('location', { search: '' })
    globalThis.fetch = ((url: string) => Promise.resolve(served(String(url).split(`${SHELF.folder}/`)[1]))) as never
  })
  afterAll(() => {
    globalThis.fetch = were.fetch
    for (const [name, was] of [['localStorage', were.local], ['location', were.location]] as const) {
      Reflect.deleteProperty(globalThis, name)
      if (was !== undefined) {
        Object.defineProperty(globalThis, name, was)
      }
    }
  })
  const whole = (path: string): Response => new Response(path === SHELF.index ? JSON.stringify(indexed()) : (fileOf(path).slice().buffer as ArrayBuffer))

  test('one not played yet; when all have been, they begin over', () => {
    expect(nextOf([1, 2, 3], [1, 3], 0.9)).toEqual({ seed: 2, played: [1, 3, 2] })
    expect(nextOf([1, 2], [2, 1], 0)).toEqual({ seed: 1, played: [1] })
    expect(nextOf([], [], 0)).toBeNull()
  })

  test('is remembered, and none that he keeps is taken', async () => {
    served = whole
    storage.removeItem(PLAYED_KEY)
    const seeds = indexed().universes.map((u) => u.seed)
    const first = (await takeMade([]))!
    expect(seeds).toContain(first.seed)
    expect(playedSeeds()).toEqual([first.seed])
    expect((await takeMade([]))?.seed).not.toBe(first.seed)
    expect(await takeMade(seeds)).toBeNull()
  })

  test('none where the files are missing or of other rules', async () => {
    served = () => new Response(null, { status: 404 })
    expect(await takeMade([])).toBeNull()
    served = (path) => (path === SHELF.index ? new Response(JSON.stringify({ ...indexed(), rules: RULES_VERSION - 1 })) : whole(path))
    expect(await takeMade([])).toBeNull()
  })

  test('a seed asked for by the address, or begun once more, runs as ever; without a universe a young star will do', async () => {
    served = whole
    const options = configUniverseDefaults()
    const env = { store: null, mode: 'story' as const, notice: null }
    put('location', { search: '?seed=12' })
    expect(await beginsFor(12, options, env)).toEqual({ seed: 12, made: null, early: false })
    put('location', { search: '' })
    expect(await beginsFor(12, options, { ...env, replaces: universeKey(12, options) })).toEqual({ seed: 12, made: null, early: false })
    expect(await beginsFor(12, { ...options, scale: options.scale + 1 }, env)).toEqual({ seed: 12, made: null, early: true })
    const begins = await beginsFor(12, options, env)
    expect(begins.early).toBe(false)
    expect(begins.seed).toBe(begins.made!.seed)
    served = () => new Response(null, { status: 404 })
    expect(await beginsFor(12, options, env)).toEqual({ seed: 12, made: null, early: true })
  })
})

describe('one who cannot wait', () => {
  test('takes a star from 400 million years on', () => {
    const { frame, seed } = openAge600()
    expect(earlySearch({ ...frame, worldYear: CRADLE.earlyFrom - 1 }, seed)).toEqual({ cradle: null, next: CRADLE.earlyFrom })
    const at = earlySearch({ ...frame, worldYear: CRADLE.earlyFrom }, seed)
    expect(at.next).toBe(CRADLE.earlyFrom + CRADLE.searchEvery)
    expect(at.cradle).not.toBeNull()
  })
})

/* A first star whose world nothing grows on: a barren rock of the universe of seed 2. */
const DEAD = { star: 5590, slot: 0 }

function deadFound(): Found {
  const { frame, seed } = openAge600()
  const facts = starFactsAt(frame, seed, frame.id.subarray(0, frame.count).indexOf(DEAD.star))
  return { cradle: { hostId: DEAD.star, sysId: facts.sysId, wet: DEAD.slot, dead: DEAD.slot, giant: -1, belt: false, stage: CRADLE_STAGE.anyWorld }, facts, since: frame.time }
}

describe('a Story whose first world is dead', () => {
  test('lands on it, stands there, and a seed sown on it is refused without harm', () => {
    const page = openPage()
    try {
      const { host, frame, seed } = openAge600()
      const found = deadFound()
      const s = wakeStory(frame, seed, storyAt(found))
      s.step(5)
      const { landings, scene } = s.journey.stay!
      const { system, ship } = scene.flight
      const world = system.worlds.find((w) => w.moon < 0 && system.facts.planets[w.planet].slot === DEAD.slot)!
      Object.assign(ship, { x: world.x + world.r, y: world.y, vx: world.vx, vy: world.vy })
      ship.feel(system)
      landings.begin(world, 0, 0)
      answerGround()
      s.step(12)
      expect(landings.land.phase).toBe('foot')
      host.handle({ type: 'command', command: { type: 'act', kind: 'seed', sysId: found.cradle.sysId, slot: DEAD.slot, cell: 0, strength: 1 } })
      for (let k = 0; k < 10; k++) {
        host.advance(16)
      }
      expect(host.snapshot(0).frame.epoch).toBe('cosmos')
      landings.land.ports.done(null)
      s.step(3)
      expect(s.journey.stay).not.toBeNull()
    } finally {
      page.leave()
    }
  })

  test('is left by a jump to another star', () => {
    const leave = standInPage()
    try {
      const r = storyRig()
      const { cradle, since } = deadFound()
      const inside = r.journey as unknown as { resume(story: unknown, lastsS: number): boolean }
      expect(inside.resume(keptAt(r, { cradle, since }), 0)).toBe(true)
      const free = (): boolean => r.journey.stay !== null && r.loop.now === r.journey.stay.landings
      expect(r.until(free)).toBe(true)
      r.needs.fuel = 0.9
      r.press('KeyM')
      expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 300)).toBe(true)
      const map = r.loop.now as MapScene
      const light = map.lights.find((l) => l.open)!
      r.input.seen = true
      for (let k = 0; k < 40; k++) {
        Object.assign(r.input, { mx: map.at(light).x, my: map.at(light).y })
        r.tick()
      }
      r.input.held = true
      expect(r.until(() => r.loop.now instanceof Leap, 400)).toBe(true)
      r.input.held = false
      expect(r.until(() => r.loop.now instanceof Arrival, 3000)).toBe(true)
      expect(r.until(free, 3000)).toBe(true)
      expect(r.journey.stay?.cradle.hostId).toBe(light.id)
    } finally {
      leave()
    }
  }, 60_000)
})
