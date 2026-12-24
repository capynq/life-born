import { describe, expect, test } from 'bun:test'
import { deserialize } from 'node:v8'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { Kind } from '../src/sim/bodies'
import type { GalaxySource } from '../src/galaxies/cluster'
import { GalaxyChronicle, type ChronicleRow } from '../src/galaxies/chronicle'
import { HOLE_STATE } from '../src/features/smbh'
import { GalaxyTracker } from '../src/galaxies/tracker'
import { NameBook } from '../src/names/book'
import { moonRef, planetRef } from '../src/names/bodyNames'
import { NamedSystems } from '../src/names/namedSystem'
import { loadSavedNames, saveSavedNames, type NameStorage } from '../src/names/store'
import { Naming } from '../src/app/naming'
import type { NamingPort } from '../src/app/ports'
import type { RenameSubject } from '../src/app/renameSubject'
import { SIM_FINGERPRINT, type SavedRef, type SaveRecord } from '../src/save/format'
import { readUniverseFile, writeUniverseFile } from '../src/save/universeFile'
import { systemOfStar } from '../src/systems/seed'
import { rogueTitleOf } from '../src/ui/describeStar'
import { say } from '../src/ui/messages'
import type { KeyValueStorage } from '../src/ui/onboarding'
import type { FeedRecord } from '../src/worker/feed'

const SEED = 5
const KEY = 'lifeborn.names.test'

function systemWithMoons(): { sysId: number; planet: number; moon: number } {
  for (let sysId = 1; sysId < 400; sysId++) {
    const planets = systemOfStar(SEED, sysId).planets
    const index = planets.findIndex((p) => p.moons.length > 0)
    if (planets.length > 1 && index >= 0) {
      return { sysId, planet: index, moon: 0 }
    }
  }
  throw new Error('no system with a moon')
}

function memory(): KeyValueStorage & NameStorage & { raw: Map<string, string> } {
  const raw = new Map<string, string>()
  return {
    raw,
    get: (key) => raw.get(key) ?? null,
    set: (key, value) => {
      raw.set(key, value)
    },
    getItem: (key) => raw.get(key) ?? null,
    setItem: (key, value) => {
      raw.set(key, value)
    },
  }
}

interface Fixture {
  naming: Naming
  storage: ReturnType<typeof memory>
  subject: { current: RenameSubject | null }
  galaxies: Map<number, { name: string; tag: string; auto: string }>
  saved: SavedRef[]
  toasts: string[]
}

function fixture(storage = memory(), resumed?: ConstructorParameters<typeof Naming>[3]): Fixture {
  const subject: Fixture['subject'] = { current: null }
  const saved: SavedRef[] = []
  const toasts: string[] = []
  const galaxies: Fixture['galaxies'] = new Map([[7, { name: 'Veralor', tag: 'LBG-0001', auto: 'Veralor' }], [8, { name: 'Imoken', tag: 'LBG-0002', auto: 'Imoken' }]])
  const port: NamingPort = {
    latest: () => null,
    selected: () => null,
    subject: () => subject.current,
    saveOnce: (ref) => {
      if (saved.some((r) => JSON.stringify(r) === JSON.stringify(ref))) {
        return false
      }
      saved.push(ref)
      return true
    },
    galaxies: {
      find: (uid) => galaxies.get(uid),
      autoNameOf: (uid) => galaxies.get(uid)?.auto,
      otherNames: (uid) => [...galaxies].filter(([id]) => id !== uid).map(([, g]) => g.name.toLowerCase()),
      rename: (uid, text) => {
        const g = galaxies.get(uid)
        if (g !== undefined) {
          g.name = text === '' ? g.auto : text
        }
      },
    },
    quiet: () => true,
    tipsOn: () => true,
    systemOf: (id) => id,
    galaxyNameOfBody: () => undefined,
    heartTitleOf: () => null,
    massOf: () => undefined,
    pushStory: () => undefined,
    toast: (messages) => {
      toasts.push(...messages.map((m) => m.text))
    },
    hint: () => undefined,
  }
  return { naming: new Naming(SEED, storage, KEY, resumed, port), storage, subject, galaxies, saved, toasts }
}

describe('naming a planet or moon', () => {
  const { sysId, planet, moon } = systemWithMoons()
  const host = 4000
  const planetSubject: RenameSubject = { kind: 'planet', sysId, hostId: host, index: planet, moon: null }
  const moonSubject: RenameSubject = { kind: 'planet', sysId, hostId: host, index: planet, moon }

  test('renaming a planet changes its name in the system and the card naming, and its moons follow', () => {
    const f = fixture()
    const before = f.naming.hostSpecOf(sysId, host).planets[planet]
    f.subject.current = planetSubject
    expect(f.naming.namingOfSubject(planetSubject)).toMatchObject({ name: before.name, generated: before.name, editable: true, tag: '' })
    expect(f.naming.rename('Harbour')).toMatchObject({ ok: true, restored: false })
    const after = f.naming.hostSpecOf(sysId, host).planets[planet]
    expect(after.name).toBe('Harbour')
    expect(after.moons[moon].name.startsWith('Harbour ')).toBe(true)
    expect(f.naming.namingOfSubject(planetSubject)).toMatchObject({ name: 'Harbour', generated: before.name })
  })

  test('the first name saves a planet, a moon or a rogue planet, with the star toast, and a second name does not save again', () => {
    const f = fixture()
    f.subject.current = planetSubject
    f.naming.rename('Harbour')
    expect(f.saved).toEqual([{ kind: 'planet', id: host, planet }])
    expect(f.toasts).toEqual(['Harbour is saved · Y opens Saved'])
    f.naming.rename('Haven')
    expect(f.saved).toHaveLength(1)
    expect(f.toasts).toHaveLength(1)
    f.subject.current = moonSubject
    f.naming.rename('Lantern')
    expect(f.saved[1]).toEqual({ kind: 'moon', id: host, planet, moon })
    f.subject.current = { kind: 'rogue', sysId, hostId: 9000, index: 1, title: rogueTitleOf('Origin', 1) }
    f.naming.rename('Wanderer')
    expect(f.saved[2]).toEqual({ kind: 'star', id: 9000 })
    expect(f.toasts[2]).toBe('Wanderer is saved · Y opens Saved')
    f.naming.rename('')
    expect(f.toasts).toHaveLength(3)
  })

  test('a refused name saves nothing, and neither does naming a galaxy', () => {
    const f = fixture()
    f.subject.current = planetSubject
    f.naming.rename('x'.repeat(21))
    f.subject.current = { kind: 'galaxy', uid: 7 }
    f.naming.rename('Home Cluster')
    expect(f.saved).toEqual([])
    expect(f.toasts).toEqual([])
  })

  test('a moon can be named on its own, and an empty name gives the generated one back', () => {
    const f = fixture()
    f.subject.current = moonSubject
    const generated = f.naming.hostSpecOf(sysId, host).planets[planet].moons[moon].name
    expect(f.naming.rename('Lantern')).toMatchObject({ ok: true })
    expect(f.naming.hostSpecOf(sysId, host).planets[planet].moons[moon].name).toBe('Lantern')
    expect(f.naming.hostSpecOf(sysId, host).planets[planet].name).not.toBe('Lantern')
    expect(f.naming.rename('')).toMatchObject({ ok: true, restored: true })
    expect(f.naming.hostSpecOf(sysId, host).planets[planet].moons[moon].name).toBe(generated)
  })

  test('the same rules as a star: length, letters, and a name another body holds', () => {
    const f = fixture()
    f.subject.current = planetSubject
    expect(f.naming.checkName('x'.repeat(21))).toEqual({ ok: false, reason: 'tooLong' })
    expect(f.naming.checkName('Bad<>')).toEqual({ ok: false, reason: 'badChars' })
    expect(f.naming.rename('Harbour')).toMatchObject({ ok: true })
    f.subject.current = { ...planetSubject, index: planet === 0 ? 1 : 0 }
    expect(f.naming.checkName('harbour')).toEqual({ ok: false, reason: 'taken' })
    expect(f.naming.rename('Harbour')).toEqual({ ok: false, reason: 'taken' })
    f.subject.current = planetSubject
    expect(f.naming.checkName('Harbour')).toMatchObject({ ok: true })
  })

  test('a name outlives a reload through the names store, and a resumed save through the names state', () => {
    const f = fixture()
    f.subject.current = planetSubject
    f.naming.rename('Harbour')
    f.subject.current = moonSubject
    f.naming.rename('Lantern')

    const reloaded = fixture(f.storage)
    const planets = reloaded.naming.hostSpecOf(sysId, host).planets
    expect(planets[planet].name).toBe('Harbour')
    expect(planets[planet].moons[moon].name).toBe('Lantern')

    const state = f.naming.book.exportState()
    expect(state.bodies).toEqual([[planetRef(sysId, planet), 'Harbour'], [moonRef(sysId, planet, moon), 'Lantern']])
    const resumed = fixture(memory(), JSON.parse(JSON.stringify(state)))
    expect(resumed.naming.hostSpecOf(sysId, host).planets[planet].name).toBe('Harbour')
    expect(resumed.naming.hostSpecOf(sysId, host).planets[planet].moons[moon].name).toBe('Lantern')
  })

  test('the name stays with the system when the star is renamed or becomes another body', () => {
    const f = fixture()
    f.subject.current = planetSubject
    f.naming.rename('Harbour')
    const spec = new NamedSystems(SEED).of(sysId, 'Other', { version: f.naming.book.bodyVersion, get: (ref) => f.naming.book.bodyName(ref) })
    expect(spec.designation).toBe('Other')
    expect(spec.planets[planet].name).toBe('Harbour')
    const sibling = spec.planets.find((p) => p.index !== planet)
    expect(sibling?.name.startsWith('Other ')).toBe(true)
  })

  test('a planet torn free keeps its name as a rogue', () => {
    const f = fixture()
    f.subject.current = planetSubject
    f.naming.rename('Harbour')
    const title = rogueTitleOf('Origin', planet)
    const rogue: RenameSubject = { kind: 'rogue', sysId, hostId: 9000, index: planet, title }
    f.subject.current = rogue
    expect(f.naming.namingOfSubject(rogue)).toMatchObject({ name: 'Harbour', generated: title })
    expect(f.naming.rogueTitle(sysId, planet, title)).toBe('Harbour')
    expect(f.naming.rename('')).toMatchObject({ ok: true, restored: true })
    expect(f.naming.rogueTitle(sysId, planet, title)).toBe(title)
  })

  test('a rogue planet can be named, and the feed names a stripped planet by the name given', () => {
    const f = fixture()
    const title = rogueTitleOf('Origin', 1)
    const rogue: RenameSubject = { kind: 'rogue', sysId, hostId: 9000, index: 1, title }
    f.subject.current = rogue
    expect(f.naming.namingOfSubject(rogue)).toMatchObject({ name: title, generated: title })
    expect(f.naming.rename('Wanderer')).toMatchObject({ ok: true })
    expect(f.naming.namingOfSubject(rogue)).toMatchObject({ name: 'Wanderer', generated: title })
    f.naming.book.apply([{ type: 'starBorn', time: 0, subjectId: sysId, otherId: -1, x: 0, y: 0, value: 0 }], { galaxyNameOfBody: () => undefined, heartTitleOf: () => null, hostOfSystem: () => sysId, massOf: () => undefined })
    const strip: FeedRecord = { type: 'planetStripped', time: 1, subjectId: sysId, otherId: -1, x: 0, y: 0, value: 1 }
    f.naming.book.apply([strip], { galaxyNameOfBody: () => undefined, heartTitleOf: () => null, hostOfSystem: () => sysId, massOf: () => undefined })
    expect(strip.names?.planet).toBe('Wanderer')
    expect(say('planetLost', strip.names?.planet ?? '').text).toContain('Wanderer')
  })

  test('the names travel in a universe file with the rest of the page', async () => {
    const f = fixture()
    f.subject.current = planetSubject
    f.naming.rename('Harbour')
    const fixtureRecord = deserialize(gunzipSync(readFileSync(new URL('./fixtures/save-seed2.600.v8.gz', import.meta.url).pathname))) as SaveRecord
    const record: SaveRecord = { ...fixtureRecord, page: { ...fixtureRecord.page, names: f.naming.book.exportState() } }
    const back = await readUniverseFile(await writeUniverseFile(record))
    expect(back.page.names.bodies).toEqual(record.page.names.bodies)
    const resumed = fixture(memory(), back.page.names)
    expect(resumed.naming.hostSpecOf(sysId, host).planets[planet].name).toBe('Harbour')
  })

  test('the names store accepts a book without body names and refuses bad ones', () => {
    const storage = memory()
    saveSavedNames(storage, KEY, { v: 1, fingerprint: SIM_FINGERPRINT, given: [], everGiven: [] })
    expect(loadSavedNames(storage, KEY)?.bodies).toBeUndefined()
    saveSavedNames(storage, KEY, { v: 1, fingerprint: SIM_FINGERPRINT, given: [], everGiven: [], bodies: [['p1.0', 'Harbour']] })
    expect(loadSavedNames(storage, KEY)?.bodies).toEqual([['p1.0', 'Harbour']])
    storage.setItem(KEY, JSON.stringify({ v: 1, fingerprint: 'x', given: [], everGiven: [], bodies: [['p1.0', 3]] }))
    expect(loadSavedNames(storage, KEY)).toBeUndefined()
    expect(new NameBook(1).exportState().bodies).toBeUndefined()
  })
})

describe('naming a galaxy', () => {
  test('the card naming holds the name and the tag, and an empty name gives the first one back', () => {
    const f = fixture()
    const subject: RenameSubject = { kind: 'galaxy', uid: 7 }
    f.subject.current = subject
    expect(f.naming.namingOfSubject(subject)).toMatchObject({ name: 'Veralor', tag: 'LBG-0001', generated: 'Veralor', editable: true })
    expect(f.naming.rename('Home Cluster')).toMatchObject({ ok: true, restored: false })
    expect(f.naming.namingOfSubject(subject)).toMatchObject({ name: 'Home Cluster', generated: 'Veralor' })
    expect(f.naming.rename('')).toMatchObject({ ok: true, restored: true })
    expect(f.galaxies.get(7)?.name).toBe('Veralor')
  })

  test('a galaxy cannot take the name of another galaxy', () => {
    const f = fixture()
    f.subject.current = { kind: 'galaxy', uid: 7 }
    expect(f.naming.checkName('imoken')).toEqual({ ok: false, reason: 'taken' })
    expect(f.naming.rename('Imoken')).toEqual({ ok: false, reason: 'taken' })
  })
})

function sourceOf(n: number): GalaxySource {
  return {
    count: n,
    id: Array.from({ length: n }, (_, i) => i),
    kind: new Array(n).fill(Kind.Star),
    x: Array.from({ length: n }, (_, i) => (i % 17) * 3),
    y: Array.from({ length: n }, (_, i) => Math.floor(i / 17) * 3),
    vx: new Array(n).fill(0),
    vy: new Array(n).fill(0),
    mass: new Array(n).fill(1),
    age: new Array(n).fill(1),
  }
}

const range = (a: number, b: number): number[] => Array.from({ length: b - a }, (_, k) => a + k)

function stepper(tracker: GalaxyTracker): (groups: number[][], runs?: number) => void {
  const source = sourceOf(340)
  let clock = 0
  let time = 0
  return (groups, runs = 1) => {
    for (let k = 0; k < runs; k++) {
      time += 1
      clock += 2000
      ;(tracker as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => groups }
      tracker.observe(source, time, clock)
    }
  }
}

describe('the tracker keeps a galaxy name the player gave', () => {
  test('the name stays through later runs, saves and a merge into the bigger galaxy', () => {
    const tracker = new GalaxyTracker(7)
    const step = stepper(tracker)
    const small = range(0, 40)
    const big = range(40, 140)
    step([big, small], 40)
    const smallGalaxy = tracker.list.find((g) => g.count === 40)!
    const bigGalaxy = tracker.list.find((g) => g.count === 100)!
    const first = smallGalaxy.name
    expect(tracker.rename(smallGalaxy.uid, 'Home Cluster')).toBe(true)
    expect(tracker.autoNameOf(smallGalaxy.uid)).toBe(first)
    step([big, small], 5)
    expect(tracker.find(smallGalaxy.uid)?.name).toBe('Home Cluster')

    const saved = JSON.parse(JSON.stringify(tracker.exportState()))
    const restored = new GalaxyTracker(7)
    restored.importState(saved)
    expect(restored.find(smallGalaxy.uid)?.name).toBe('Home Cluster')
    expect(restored.autoNameOf(smallGalaxy.uid)).toBe(first)
    expect(restored.byName(first)?.uid).toBe(smallGalaxy.uid)

    expect(tracker.rename(bigGalaxy.uid, 'Great Wheel')).toBe(true)
    step([[...big, ...small]], 80)
    expect(tracker.list).toHaveLength(1)
    expect(tracker.list[0].name).toBe('Great Wheel')
  })

  test('an empty name restores the first one, and an unknown galaxy is refused', () => {
    const tracker = new GalaxyTracker(7)
    const step = stepper(tracker)
    step([range(0, 60)], 5)
    const galaxy = tracker.list[0]
    const first = galaxy.name
    tracker.rename(galaxy.uid, 'Home Cluster')
    expect(tracker.rename(galaxy.uid, '')).toBe(true)
    expect(tracker.find(galaxy.uid)?.name).toBe(first)
    expect(tracker.autoNameOf(galaxy.uid)).toBe(first)
    expect(tracker.rename(999, 'Nowhere')).toBe(false)
  })
})

describe('the chronicle follows a renamed galaxy', () => {
  test('a merge that names the new name still reaches the history of the galaxy that was renamed', () => {
    const chronicle = new GalaxyChronicle()
    const row = (uid: number, name: string): ChronicleRow => ({ uid, name, stars: 50, born: 0, mass: 1000, type: 'IRREGULAR', hole: -1, holeState: HOLE_STATE.none })
    chronicle.observe(0, [row(1, 'Veralor'), row(2, 'Imoken')])
    const entries = chronicle.observe(16, [row(1, 'Home Cluster'), row(2, 'Imoken')], [{ type: 'merged', into: 'Home Cluster', absorbed: 'Imoken' }])
    expect(entries.some((e) => e.kind === 'merge' && e.uid === 1 && e.name === 'Home Cluster')).toBe(true)
    expect(chronicle.view(1)?.name).toBe('Home Cluster')
    expect(chronicle.view(1)?.timeline.every((e) => e.name === 'Home Cluster')).toBe(true)
    expect(chronicle.view(2)?.timeline.every((e) => e.name === 'Imoken')).toBe(true)
  })

  test('history rows of the galaxy that was renamed, and the merge rows that name it, carry the new name', () => {
    const chronicle = new GalaxyChronicle()
    const row = (uid: number, name: string): ChronicleRow => ({ uid, name, stars: 50, born: 0, mass: 1000, type: 'IRREGULAR', hole: -1, holeState: HOLE_STATE.none })
    chronicle.observe(0, [row(1, 'Veralor'), row(2, 'Imoken')])
    chronicle.observe(16, [row(1, 'Veralor'), row(2, 'Imoken')], [{ type: 'merged', into: 'Veralor', absorbed: 'Imoken' }])
    chronicle.observe(32, [row(1, 'Veralor'), row(2, 'Wanderer')])
    const merge = chronicle.view(1)?.timeline.find((e) => e.kind === 'merge')
    expect(merge?.kind === 'merge' && merge.absorbed).toBe('Wanderer')
    expect(chronicle.view(2)?.timeline.every((e) => e.name === 'Wanderer')).toBe(true)
  })
})
