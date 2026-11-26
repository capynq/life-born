import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { lifeDigestOf, lifeFeature, lifeFrame, lifeRowsOf, planetLifeDigestOf } from '../src/features/life'
import { touchLife } from '../src/features/life/stamp'
import { LIFE_STRIDE } from '../src/features/life/types'
import { METALS } from '../src/features/metals'
import { HOST_KINDS, NO_ROGUE } from '../src/features/planetSystems/types'
import { captureHost, noteImpact, noteStarStarMerger, planetSystemsFeature, recordOf, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { Kind } from '../src/sim/bodies'
import { habitabilityOf, modeOfState } from '../src/systems/habitability'
import { LIFE_CAUSE, lifeDigest, openLife, type LifeSlot } from '../src/systems/life'
import { isPlanetLifeSlot, lifeSlotKind, moonDrawSlot, rogueDrawSlot } from '../src/systems/moons'
import { systemOfStar } from '../src/systems/seed'
import type { PlanetSpec } from '../src/systems/types'
import { SimHost } from '../src/worker/simHost'
import { noWindHooks } from './mass-ledger'

const STEPS = 9000
const SETTLE_STEPS = 300
const SEED2_DIGEST_AT_9000 = 'cf8b75a33ed65e0f'
const SEED2_PLANET_DIGEST_AT_9000 = '818b817a208a4236'

function regionWith(seed: number): Region {
  return new Region(seed, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
    .install(stellarEvolutionFeature)
    .install(planetSystemsFeature)
    .install(lifeFeature)
}

function bornStar(region: Region): number {
  const id = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: 12 })
  region.bodies.metal[region.bodies.indexOf(id)] = 12 * METALS.solar
  ignite(region, region.bodies.indexOf(id), 'pairs')
  return id
}

const STAR_MASS = 12

function seedWith(icy: boolean): { seed: number; planet: PlanetSpec } {
  for (let seed = 1; ; seed++) {
    const planet = systemOfStar(seed, 1).planets.find(
      (candidate) => (candidate.composition === 'rocky' || (icy && candidate.composition === 'icy')) && candidate.massEarth >= 0.5 && (habitabilityOf(candidate, STAR_MASS).cls === 'icy-ocean') === icy,
    )
    if (planet !== undefined) {
      return { seed, planet }
    }
  }
}

const seedWithRocky = (): { seed: number; planet: PlanetSpec } => seedWith(false)

function seedWithHabitable(): { seed: number; planet: PlanetSpec } {
  for (let seed = 1; ; seed++) {
    const planet = systemOfStar(seed, 1).planets.find((candidate) => candidate.composition === 'rocky' && candidate.massEarth >= 0.5 && modeOfState(habitabilityOf(candidate, STAR_MASS)) === 1)
    if (planet !== undefined) {
      return { seed, planet }
    }
  }
}

function entryOf(slot: number, mode: 1 | 2, rung: number): LifeSlot {
  return { ...openLife(slot, mode, 1), rung }
}

function drained(region: Region): SimEvent[] {
  return region.events.drain().filter((event) => event.type === 'lifeFell' || event.type === 'lifeRose')
}

function setLife(region: Region, id: number, life: LifeSlot[] | undefined): SystemRecord {
  const record = recordOf(region, id) as SystemRecord
  const next = { ...record, life }
  region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, next)
  return next
}

describe('the life hooks on a planet record', () => {
  noWindHooks()

  test('a surface world hit by a tier 4 impact falls to nothing and is announced; a record that predates life is left alone', () => {
    const { seed, planet } = seedWithRocky()
    const region = regionWith(seed)
    const star = bornStar(region)
    const record = setLife(region, star, [entryOf(planet.index, 1, 4)])
    region.events.drain()
    noteImpact(region, { hostId: star, record, planet, tier: 4, shower: false, bin: 7, traits: 0, live: true })
    const after = (recordOf(region, star) as SystemRecord).life as LifeSlot[]
    expect(after).toHaveLength(1)
    expect(after[0]).toMatchObject({ slot: planet.index, mode: 1, rung: 0, banked: 0, tries: 1 })
    const events = drained(region)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ type: 'lifeFell', sysId: star, hostId: star, index: planet.index, from: 4, to: 0, mode: 1, cause: LIFE_CAUSE.impact })

    const bare = setLife(region, star, undefined)
    noteImpact(region, { hostId: star, record: bare, planet, tier: 4, shower: false, bin: 8, traits: 0, live: true })
    expect((recordOf(region, star) as SystemRecord).life).toBeUndefined()
    expect(drained(region)).toHaveLength(0)
  })

  test('a hit on a world the tick has not read yet opens its entry first, so the hit counts and the host is read up to the hit', () => {
    const { seed, planet } = seedWithHabitable()
    const region = regionWith(seed)
    const star = bornStar(region)
    const record = setLife(region, star, [])
    region.time = 5000
    noteImpact(region, { hostId: star, record, planet, tier: 4, shower: false, bin: 4990, traits: 0, live: true })
    const after = (recordOf(region, star) as SystemRecord).life as LifeSlot[]
    expect(after).toHaveLength(1)
    expect(after[0]).toMatchObject({ slot: planet.index, mode: 1, rung: 0, tries: 1 })
    expect(after[0].since).toBeLessThanOrEqual(4991)
    expect((recordOf(region, star) as SystemRecord).lifeAt).toBe(4991)
  })

  test('under ice a tier 3 hit changes nothing, and a tier 4 hit acts as tier 3 (microbes kept or lost by the keyed coin)', () => {
    const { seed, planet } = seedWith(true)
    const region = regionWith(seed)
    const star = bornStar(region)
    region.time = 5000
    const record = setLife(region, star, [entryOf(planet.index, 2, 4)])
    record.lifeAt = 4990
    region.events.drain()
    noteImpact(region, { hostId: star, record, planet, tier: 3, shower: false, bin: 4990, traits: 0, live: true })
    expect((recordOf(region, star) as SystemRecord).life?.[0]).toMatchObject({ mode: 2, rung: 4, tries: 0 })
    expect(drained(region)).toHaveLength(0)
    noteImpact(region, { hostId: star, record: recordOf(region, star) as SystemRecord, planet, tier: 4, shower: false, bin: 4990, traits: 0, live: true })
    const hit = (recordOf(region, star) as SystemRecord).life?.[0] as LifeSlot
    expect(hit.tries).toBe(1)
    expect(hit.rung === 0 || hit.rung === 1).toBe(true)
  })

  test('a star-star merger ends every open spell of the kept record with cause merger, and a record that predates life stays so', () => {
    const { seed, planet } = seedWithRocky()
    const region = regionWith(seed)
    const heavyId = bornStar(region)
    const lightId = region.addBody({ kind: Kind.Star, x: 5, y: 0, mass: 3 })
    const remnantId = region.addBody({ kind: Kind.Star, x: 0, y: 1, mass: 15 })
    setLife(region, heavyId, [entryOf(planet.index, 1, 3)])
    const heavy = captureHost(region, region.bodies.indexOf(heavyId))
    const light = captureHost(region, region.bodies.indexOf(lightId))
    region.events.drain()
    noteStarStarMerger(region, heavy, light, remnantId, Kind.Star)
    const life = recordOf(region, remnantId)?.life as LifeSlot[]
    expect(life).toHaveLength(1)
    expect(life[0]).toMatchObject({ slot: planet.index, mode: 0, rung: 0, banked: 0, cause: LIFE_CAUSE.merger, tries: 1 })
    expect(life[0].endedAt).toBe(region.time)
    expect(drained(region)).toMatchObject([{ type: 'lifeFell', hostId: remnantId, from: 3, to: 0, cause: LIFE_CAUSE.merger }])

    const olderId = region.addBody({ kind: Kind.Star, x: 9, y: 9, mass: 12 })
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(olderId, { sysId: olderId, mask: 0, cut: 0, rogueIdx: 255 })
    const older = captureHost(region, region.bodies.indexOf(olderId))
    const other = region.addBody({ kind: Kind.Star, x: 9, y: 8, mass: 15 })
    noteStarStarMerger(region, older, light, other, Kind.Star)
    expect(Object.hasOwn(recordOf(region, other) as object, 'life') && recordOf(region, other)?.life !== undefined).toBe(false)
  })

  test('a world the merged star keeps habitable opens its new spell at the merger, not at the next read on the grid', () => {
    const { seed, planet } = seedWithHabitable()
    const region = regionWith(seed)
    const heavyId = bornStar(region)
    const lightId = region.addBody({ kind: Kind.Star, x: 5, y: 0, mass: 3 })
    region.time = 5000
    region.bodies.age[region.bodies.indexOf(heavyId)] = 5000
    const record = setLife(region, heavyId, [entryOf(planet.index, 1, 3)])
    record.lifeAt = 4995
    const remnantId = region.addBody({ kind: Kind.Star, x: 0, y: 1, mass: STAR_MASS })
    const heavy = captureHost(region, region.bodies.indexOf(heavyId))
    const light = captureHost(region, region.bodies.indexOf(lightId))
    noteStarStarMerger(region, heavy, light, remnantId, Kind.Star)
    const merged = recordOf(region, remnantId) as SystemRecord
    expect(merged.lifeAt).toBe(5000)
    expect(merged.life?.[0]).toMatchObject({ slot: planet.index, mode: 1, rung: 0, banked: 0, since: 5000, run: 5000, tries: 1, endedAt: 5000, cause: LIFE_CAUSE.merger })
  })
})

describe('the life table of a frame', () => {
  noWindHooks()

  test('rows are sorted by host and slot, carry the code and epoch times, and decode back; endedAt stays -1 for never', () => {
    const { seed, planet } = seedWithRocky()
    const region = regionWith(seed)
    const first = bornStar(region)
    const second = region.addBody({ kind: Kind.Star, x: 20, y: 0, mass: 9 })
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(second, { sysId: second, mask: 0, cut: 0, rogueIdx: 255, life: [{ ...entryOf(3, 2, 5), since: 40, run: 30, endedAt: 55, cause: LIFE_CAUSE.star }] })
    setLife(region, first, [entryOf(planet.index, 1, 7)])
    region.time = 100
    const offset = region.time - region.epochTime()
    const rows = lifeRowsOf(lifeFrame(region))
    expect(rows.map((row) => row.hostId)).toEqual([first, second].sort((a, b) => a - b))
    const a = rows.find((row) => row.hostId === first)
    const b = rows.find((row) => row.hostId === second)
    expect(a).toEqual({ hostId: first, slot: planet.index, mode: 1, rung: 7, cause: LIFE_CAUSE.none, since: 1 - offset, endedAt: -1 })
    expect(b).toEqual({ hostId: second, slot: 3, mode: 2, rung: 5, cause: LIFE_CAUSE.star, since: 40 - offset, endedAt: 55 - offset })
    expect(lifeRowsOf(undefined)).toEqual([])
  })
  test('the rows go out as a fresh copy each frame and follow a write to a list once it is touched', () => {
    const { seed, planet } = seedWithRocky()
    const region = regionWith(seed)
    const star = bornStar(region)
    setLife(region, star, [entryOf(planet.index, 1, 3)])
    touchLife(region)
    const first = lifeFrame(region)
    const again = lifeFrame(region)
    expect(again).toEqual(first)
    expect(again.buffer).not.toBe(first.buffer)
    setLife(region, star, [entryOf(planet.index, 1, 5)])
    touchLife(region)
    expect(lifeRowsOf(lifeFrame(region))[0].rung).toBe(5)
  })
})

const heard: SimEvent[] = []

interface Settled {
  host: SimHost
  digest: string
}

function universe(strip: boolean, stripFrom?: SimHost): Settled {
  const host =
    stripFrom === undefined
      ? new SimHost({ seed: 2, threads: 0 })
      : (() => {
          const save = structuredClone(stripFrom.takeSave(0))
          if (strip) {
            for (const [, record] of save.snapshot.components.planetSystems as [number, SystemRecord][]) {
              delete record.life
            }
          }
          return new SimHost({ seed: 2, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
        })()
  if (stripFrom === undefined) {
    host.handle({ type: 'command', command: { type: 'bang' } })
    for (const type of ['lifeRose', 'lifeFell'] as const) {
      host.region.events.on(type, (event) => {
        heard.push(event)
      })
    }
    while (host.region.steps < STEPS) {
      host.region.step()
    }
  } else {
    for (let s = 0; s < SETTLE_STEPS; s++) {
      host.region.step()
    }
  }
  return { host, digest: lifeDigestOf(host.region) }
}

function liveEntries(host: SimHost): Map<string, LifeSlot> {
  const out = new Map<string, LifeSlot>()
  for (const [id, record] of host.region.component<SystemRecord>(SYSTEM_COMPONENT).entries()) {
    for (const entry of [...(record.life ?? []), ...(record.moonLife ?? [])]) {
      out.set(`${id}:${entry.slot}`, entry)
    }
  }
  return out
}

describe('life in the default universe', () => {
  const base = universe(false)

  test('seed 2 at 9,000 steps holds worlds that have been habitable, and the digest is pinned', () => {
    expect(planetLifeDigestOf(base.host.region)).toBe(SEED2_PLANET_DIGEST_AT_9000)
    expect(base.digest).toBe(SEED2_DIGEST_AT_9000)
    const entries = [...liveEntries(base.host).values()]
    expect(entries.length).toBeGreaterThan(20)
    expect(entries.some((entry) => entry.mode === 1)).toBe(true)
    expect(entries.every((entry) => entry.rung >= 0 && entry.rung <= 7)).toBe(true)
    expect(lifeRowsOf(lifeFrame(base.host.region))).toHaveLength(entries.length)
  }, 120_000)

  test('every entry and event names its world by its life slot: a host\'s planets below 8, its moons 64 to 127, a rogue its own rogueDrawSlot(rogueIdx)', () => {
    let moons = 0
    for (const [, record] of base.host.region.component<SystemRecord>(SYSTEM_COMPONENT).entries()) {
      if (record.rogueIdx !== NO_ROGUE) {
        expect({ slots: (record.life ?? []).map((e) => e.slot), moons: record.moonLife }).toEqual({ slots: (record.life ?? []).map(() => rogueDrawSlot(record.rogueIdx)), moons: undefined })
        continue
      }
      expect((record.life ?? []).every((e) => isPlanetLifeSlot(e.slot))).toBe(true)
      for (const entry of record.moonLife ?? []) {
        expect(entry.slot >= moonDrawSlot(0, 0) && entry.slot < rogueDrawSlot(0) && lifeSlotKind(entry.slot) === 'moon').toBe(true)
        moons++
      }
    }
    expect(moons).toBeGreaterThan(0)
    for (const event of heard) {
      const index = (event as { index: number }).index
      expect(isPlanetLifeSlot(index) || index >= moonDrawSlot(0, 0)).toBe(true)
    }
  })

  test('microbes rose in that run, each event a climb or a fall with a body to point at', () => {
    const rose = heard.filter((event) => event.type === 'lifeRose')
    expect(rose.length).toBeGreaterThan(0)
    for (const event of heard) {
      if (event.type === 'lifeRose') {
        expect(event.to).toBeGreaterThan(event.from)
      } else if (event.type === 'lifeFell') {
        expect(event.to).toBeLessThan(event.from)
      }
    }
    expect(rose.every((event) => event.type === 'lifeRose' && (event.mode === 1 || event.mode === 2))).toBe(true)
  })

  test('a record that predates life is back-filled the same way twice, with a spell start within a stride of the live one for most worlds (impact traits read as they stand now)', () => {
    const live = universe(false, base.host)
    const first = universe(true, base.host)
    const second = universe(true, base.host)
    expect(first.digest).toBe(second.digest)
    expect(first.digest).not.toBe('')
    const filled = liveEntries(first.host)
    const kept = liveEntries(live.host)
    const open = [...kept].filter(([, entry]) => entry.mode !== 0)
    expect(open.length).toBeGreaterThan(5)
    let found = 0
    let near = 0
    for (const [key, entry] of open) {
      const back = filled.get(key)
      if (back !== undefined && back.mode === entry.mode) {
        found++
        near += Math.abs(back.since - entry.since) <= LIFE_STRIDE + 1 ? 1 : 0
      }
    }
    expect(found).toBe(open.length)
    expect(near / found).toBeGreaterThan(0.6)
    for (const [key, entry] of filled) {
      expect(entry.mode === 0 ? kept.get(key) === undefined || kept.get(key)?.mode === 0 : kept.get(key)?.mode === entry.mode).toBe(true)
    }
    expect(lifeDigest([{ sysId: 1, life: [] }])).not.toBe(lifeDigest([]))
  }, 300_000)

  test('a save whose bombard and life ticks fall on different steps still back-fills every host', () => {
    const shifted = universe(false, base.host)
    for (let s = 0; s < 7; s++) {
      shifted.host.region.step()
    }
    const save = structuredClone(shifted.host.takeSave(0))
    delete save.snapshot.scheduler['life.tick']
    for (const [, record] of save.snapshot.components.planetSystems as [number, SystemRecord][]) {
      delete record.life
    }
    const older = new SimHost({ seed: 2, threads: 0, resume: { snapshot: save.snapshot, host: save.host, tolerant: true } })
    for (let s = 0; s < 900; s++) {
      older.region.step()
    }
    const { region } = older
    const hosts = region.component<SystemRecord>(SYSTEM_COMPONENT).entries().filter(([id]) => HOST_KINDS.includes(region.bodies.kind[region.bodies.indexOf(id)]))
    expect(hosts.length).toBeGreaterThan(100)
    expect(hosts.filter(([, record]) => record.life === undefined)).toHaveLength(0)
    expect(region.time - (region.component<SystemRecord>(SYSTEM_COMPONENT).get(hosts[0][0])?.bin ?? 0)).toBeLessThan(2)
  }, 300_000)
})
