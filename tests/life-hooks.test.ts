import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { deserialize, serialize } from 'node:v8'
import { gunzipSync } from 'node:zlib'
import { GAME_SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { attachPair, binariesFeature, pairFrameOf, pairRecordOf } from '../src/features/binaries'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { lifeDigestOf, lifeFeature, lifeFrame, lifeRowsOf } from '../src/features/life'
import { backfillHost } from '../src/features/life/backfill'
import { hostFacts, isCandidate, modeAtAge, modeNow, stateNow } from '../src/features/life/facts'
import { touchLife } from '../src/features/life/stamp'
import { METALS } from '../src/features/metals'
import { captureHost, noteAbsorption, noteImpact, noteStarDeath, planetSystemsFeature, recordOf, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { noteTraits } from '../src/features/planetSystems/events'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { isOlderUniverse } from '../src/save/migrate'
import type { SaveRecord } from '../src/save/format'
import { Flag, Kind } from '../src/sim/bodies'
import { bodyStateHash } from '../src/sim/stateHash'
import { buildRow, effectivePlanet, hazardRow, impactsInBin, scratchImpacts } from '../src/systems/bombardment'
import { ageHost, habitabilityOf, hostTimeOf, modeOfState } from '../src/systems/habitability'
import { LIFE_CAUSE, ladderOf, openLife, type LifeSlot } from '../src/systems/life'
import { systemOfStar } from '../src/systems/seed'
import type { PlanetSpec } from '../src/systems/types'
import { openSimHost, SimHost } from '../src/worker/simHost'
import { noWindHooks } from './mass-ledger'

const FIXTURE = new URL('./fixtures/save-0d09c47.v8.gz', import.meta.url).pathname
const STAR_MASS = 12
const HIT_BIN = 4990
const TIER4_BIT = 8

function regionWith(seed: number): Region {
  return new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(planetSystemsFeature).install(lifeFeature)
}

function bornStar(region: Region): number {
  const id = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: STAR_MASS })
  region.bodies.metal[region.bodies.indexOf(id)] = STAR_MASS * METALS.solar
  ignite(region, region.bodies.indexOf(id), 'pairs')
  return id
}

function setRecord(region: Region, id: number, fields: Partial<SystemRecord>): SystemRecord {
  region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { ...(recordOf(region, id) as SystemRecord), ...fields })
  return recordOf(region, id) as SystemRecord
}

const entryAt = (region: Region, id: number, slot: number): LifeSlot | undefined => recordOf(region, id)?.life?.find((entry) => entry.slot === slot)

function openFixture(): Region {
  const saved = deserialize(gunzipSync(readFileSync(FIXTURE))) as SaveRecord
  const opened = openSimHost({ seed: saved.seed, threads: 0, resume: { snapshot: saved.snapshot, host: saved.host, tolerant: isOlderUniverse(saved) } })
  if (!opened.ok) {
    throw new Error('fixture refused')
  }
  return opened.host.region
}

/* A wet surface world x that a tier 4 strip (its wet bit) dries out, and some other slot y, in a seed's first system. */
function strippable(): { seed: number; x: PlanetSpec; y: PlanetSpec } {
  for (let seed = 1; seed < 5000; seed++) {
    const row = buildRow(seed, 1, systemOfStar(seed, 1))
    for (const p of row.planets) {
      if (p.composition !== 'rocky' || !p.wet || p.massEarth < 0.5 || p.massEarth >= 2.5) {
        continue
      }
      if (modeOfState(habitabilityOf(p, STAR_MASS)) !== 1 || modeOfState(habitabilityOf(effectivePlanet(p, 1 << p.index, 0), STAR_MASS)) !== 0) {
        continue
      }
      const other = row.planets.find((q) => q.index !== p.index)
      if (other !== undefined) {
        const spec = systemOfStar(seed, 1)
        return { seed, x: spec.planets.find((q) => q.index === p.index) as PlanetSpec, y: spec.planets.find((q) => q.index === other.index) as PlanetSpec }
      }
    }
  }
  throw new Error('no strippable world')
}

/* x at rung 3, credited to just before HIT_BIN, then a tier 4 hit on x at `bin` (its strip lands after the pass), optionally a tier 3 shower hit on y in the same bin, then the pass's trait flip. */
function stripScene(time: number, bin: number, laterHit: boolean): LifeSlot | undefined {
  const { seed, x, y } = strippable()
  const region = regionWith(seed)
  const id = bornStar(region)
  region.time = time
  const record = setRecord(region, id, { life: [{ ...openLife(x.index, 1, 100), rung: 3 }], lifeAt: bin - 0.5, traits: 0 })
  record.hit = (bin + 1) * 16 + TIER4_BIT + x.index
  noteImpact(region, { hostId: id, record, planet: x, tier: 4, shower: false, bin, traits: 0, live: true })
  if (laterHit) {
    record.hit = (bin + 1) * 16 + y.index
    noteImpact(region, { hostId: id, record, planet: y, tier: 3, shower: true, bin, traits: 0, live: true })
  }
  record.traits = 1 << x.index
  noteTraits(region, id, record, 0)
  return entryAt(region, id, x.index)
}

describe('life hooks (LB-112 and the life review)', () => {
  noWindHooks()

  test('a hit on an under-ice world of a binary host takes the tier from life\'s own pair-aware mode', () => {
    const region = openFixture()
    for (let i = 0; i < 600; i++) {
      region.step()
    }
    const { bodies } = region
    let sample: { id: number; planet: PlanetSpec } | undefined
    for (let i = 0; i < bodies.count && sample === undefined; i++) {
      const id = bodies.id[i]
      const record = recordOf(region, id)
      const facts = record === undefined ? undefined : hostFacts(region, i, record)
      if ((bodies.kind[i] !== Kind.Star && bodies.kind[i] !== Kind.WhiteDwarf) || pairFrameOf(region, id) === undefined || record === undefined || facts === undefined) {
        continue
      }
      const pairBlind = ageHost(bodies.mass[i], null, hostTimeOf(bodies, i))
      for (const planet of facts.spec.planets) {
        const entry = record.life?.find((candidate) => candidate.slot === planet.index)
        const shelledBlind = habitabilityOf(effectivePlanet(planet, record.traits ?? 0, 0), pairBlind.mass).cls === 'icy-ocean'
        if (isCandidate(facts, planet) && modeNow(stateNow(facts, planet)) === 2 && !shelledBlind && entry !== undefined && entry.mode === 2 && entry.since < Math.floor(region.time) - 2) {
          sample = { id, planet }
          break
        }
      }
    }
    expect(sample).toBeDefined()
    const { id, planet } = sample as { id: number; planet: PlanetSpec }
    const record = setRecord(region, id, { life: recordOf(region, id)?.life?.map((entry) => (entry.slot === planet.index ? { ...entry, rung: 4 } : entry)) })
    const before = entryAt(region, id, planet.index) as LifeSlot
    region.events.drain()
    const bin = Math.floor(region.time) - 1
    noteImpact(region, { hostId: id, record, planet, tier: 3, shower: false, bin, traits: record.traits ?? 0, live: true })
    const after = entryAt(region, id, planet.index) as LifeSlot
    expect({ rung: after.rung, tries: after.tries }).toEqual({ rung: before.rung, tries: before.tries })
    noteImpact(region, { hostId: id, record: recordOf(region, id) as SystemRecord, planet, tier: 4, shower: false, bin, traits: record.traits ?? 0, live: true })
    const tiers = region.events.drain().flatMap((event) => (event.type === 'planetImpact' ? [[event.tier, event.lifeTier]] : []))
    expect(tiers).toEqual([
      [3, 0],
      [4, 3],
    ])
    expect((entryAt(region, id, planet.index) as LifeSlot).tries).toBe(before.tries + 1)
  }, 300_000)

  test('a spell ended by a tier 4 strip is blamed on the impact, also when another slot was hit later in the same pass', () => {
    expect(stripScene(5000, HIT_BIN, false)).toMatchObject({ mode: 0, cause: LIFE_CAUSE.impact })
    expect(stripScene(5000, HIT_BIN, true)).toMatchObject({ mode: 0, cause: LIFE_CAUSE.impact })
  })

  test('a strip whose bin ends exactly at the pass time is seen by the trait read itself, and blamed on the impact', () => {
    expect(stripScene(5000, 4999, false)).toMatchObject({ mode: 0, cause: LIFE_CAUSE.impact })
    expect(stripScene(5000, 4999, true)).toMatchObject({ mode: 0, cause: LIFE_CAUSE.impact })
  })

  test('a hit that flips nothing on a slot whose light ends its spell at the next grid read does not take the blame', () => {
    let scene: { region: Region; id: number; planet: PlanetSpec } | undefined
    for (let seed = 1; seed < 400 && scene === undefined; seed++) {
      const region = regionWith(seed)
      const id = bornStar(region)
      region.time = 5003
      const facts = hostFacts(region, region.bodies.indexOf(id), recordOf(region, id) as SystemRecord)
      if (facts === undefined) {
        continue
      }
      const planet = facts.spec.planets.find((p) => isCandidate(facts, p) && stateNow(facts, p) !== null && modeNow(stateNow(facts, p)) === 0)
      if (planet !== undefined) {
        scene = { region, id, planet }
      }
    }
    expect(scene).toBeDefined()
    const { region, id, planet } = scene as { region: Region; id: number; planet: PlanetSpec }
    const record = setRecord(region, id, { life: [{ ...openLife(planet.index, 1, 100), rung: 3 }], lifeAt: 4995, traits: 0 })
    record.hit = (4999 + 1) * 16 + planet.index
    expect((Math.floor(region.time + 0.25) + record.sysId) % 12).toBe(0)
    lifeFeature.systems?.[0].update(region, 1 / 30)
    expect(entryAt(region, id, planet.index)).toMatchObject({ mode: 0, cause: LIFE_CAUSE.star })
  })

  test('a hit whose bin closed before the spell began does not touch the spell (as in the back-fill)', () => {
    let seed = 1
    let x = -1
    for (; x < 0; seed++) {
      const p = systemOfStar(seed, 1).planets.find((c) => c.composition === 'rocky' && c.massEarth >= 0.5 && modeOfState(habitabilityOf(c, STAR_MASS)) === 1)
      if (p !== undefined) {
        x = p.index
        break
      }
    }
    const region = regionWith(seed)
    const id = bornStar(region)
    region.time = 5001.7
    const record = setRecord(region, id, { life: [{ ...openLife(x, 1, 5000.3), banked: 0.1 }], lifeAt: 5000.5 })
    const planet = systemOfStar(seed, 1).planets.find((p) => p.index === x) as PlanetSpec
    noteImpact(region, { hostId: id, record, planet, tier: 3, shower: false, bin: 4999, traits: 0, live: true })
    expect(entryAt(region, id, x)?.tries).toBe(0)
    noteImpact(region, { hostId: id, record: recordOf(region, id) as SystemRecord, planet, tier: 3, shower: false, bin: 5000, traits: 0, live: true })
    expect(entryAt(region, id, x)?.tries).toBe(1)
  })

  test('the back-fill applies every hit a bin brings to a slot, as the live hook does, not one per bin', () => {
    for (let seed = 1; seed < 400; seed++) {
      const planet = systemOfStar(seed, 1).planets.find((c) => c.composition === 'rocky' && c.massEarth >= 0.5 && modeOfState(habitabilityOf(c, STAR_MASS)) === 1)
      if (planet === undefined) {
        continue
      }
      const row = hazardRow(seed, 1)
      const hits = scratchImpacts()
      let double = -1
      for (let bin = 0; bin < 300 && double < 0; bin++) {
        const n = impactsInBin(row, bin, 0, false, hits)
        if (hits.slice(0, n).filter((hit) => hit.slot === planet.index).length >= 2) {
          double = bin
        }
      }
      if (double < 0) {
        continue
      }
      const region = regionWith(seed)
      const id = bornStar(region)
      const now = double + 3
      region.time = now
      region.bodies.age[region.bodies.indexOf(id)] = now
      const record = setRecord(region, id, { life: undefined, lifeAt: undefined, bornAt: 0, bin: now })
      backfillHost(region, region.bodies.indexOf(id), record, now)
      const entry = entryAt(region, id, planet.index) as LifeSlot
      let expected = 0
      for (let bin = 0; bin < now; bin++) {
        const n = impactsInBin(row, bin, 0, false, hits)
        expected += hits.slice(0, n).filter((hit) => hit.slot === planet.index && bin + 1 > entry.since).length
      }
      expect(entry.since).toBeLessThan(double + 1)
      expect(expected).toBeGreaterThanOrEqual(2)
      expect(entry.tries).toBe(expected)
      return
    }
    throw new Error('no slot with two hits in one bin')
  })

  test('the frame table follows a host that hands its life to a white dwarf or leaves the universe, with no stale rows', () => {
    const region = regionWith(14)
    const id = bornStar(region)
    setRecord(region, id, { life: [{ ...openLife(3, 2, 1), rung: 4 }] })
    touchLife(region)
    expect(lifeRowsOf(lifeFrame(region)).map((row) => row.hostId)).toEqual([id])
    const host = captureHost(region, region.bodies.indexOf(id))
    region.removeBody(region.bodies.indexOf(id))
    const dwarf = region.addBody({ kind: Kind.WhiteDwarf, x: 0, y: 0, mass: 0.6 })
    noteStarDeath(region, host, dwarf, Kind.WhiteDwarf)
    expect(recordOf(region, dwarf)?.life?.length).toBe(1)
    expect(lifeRowsOf(lifeFrame(region)).map((row) => row.hostId)).toEqual([dwarf])

    const second = bornStar(region)
    setRecord(region, second, { life: [{ ...openLife(2, 1, 1), rung: 2 }] })
    touchLife(region)
    expect(lifeRowsOf(lifeFrame(region)).map((row) => row.hostId)).toEqual([dwarf, second])
    const dying = captureHost(region, region.bodies.indexOf(second))
    region.removeBody(region.bodies.indexOf(second))
    const star = region.addBody({ kind: Kind.NeutronStar, x: 0, y: 0, mass: 1.4 })
    noteStarDeath(region, dying, star, Kind.NeutronStar)
    expect(lifeRowsOf(lifeFrame(region)).map((row) => row.hostId)).toEqual([dwarf])

    const hole = region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
    noteAbsorption(region, region.bodies.indexOf(hole), region.bodies.indexOf(dwarf))
    region.removeBody(region.bodies.indexOf(dwarf))
    expect(lifeRowsOf(lifeFrame(region))).toEqual([])
  })
})

function invariantsOf(region: Region): string[] {
  const bad: string[] = []
  for (const [id, record] of region.component<SystemRecord>(SYSTEM_COMPONENT).entries()) {
    let last = -1
    for (const e of record.life ?? []) {
      const k = `${id}:${e.slot}`
      if (e.slot <= last) bad.push(`${k} order`)
      last = e.slot
      if (![e.since, e.run, e.banked, e.endedAt].every(Number.isFinite)) bad.push(`${k} not finite`)
      if (e.mode === 0 && e.rung !== 0) bad.push(`${k} mode 0 at rung ${e.rung}`)
      if (e.mode !== 0 && e.rung > 1 && !ladderOf(e.mode).some((r) => r.rung === e.rung)) bad.push(`${k} rung ${e.rung} off ladder ${e.mode}`)
      if (record.lifeAt !== undefined && e.since > record.lifeAt + 1e-9) bad.push(`${k} since after lifeAt`)
      if (e.run > e.since + 1e-9) bad.push(`${k} run after since`)
      if (e.endedAt >= 0 && e.mode !== 0 && e.since < e.endedAt - 1e-9) bad.push(`${k} reopened before it ended`)
      if (e.banked < 0) bad.push(`${k} banked < 0`)
    }
    if (record.lifeAt !== undefined && record.lifeAt > region.time + 1e-9) bad.push(`${id} lifeAt ahead of time`)
  }
  return bad
}

/* A pair whose first star to die leaves a white dwarf beside a living star, stepped until the living star is flagged giant; the pure light curve at the host's age (modeAtAge, which ages the pair by its living star's lifetime, B once the stage says A died) is compared with the live read on every candidate slot. */
function wdStarSlots(seed: number, mA: number, mB: number): { dead: string; regime: string; slots: number; disagree: number } {
  const region = new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(binariesFeature).install(planetSystemsFeature).install(lifeFeature)
  const id = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: mA + mB })
  region.bodies.metal[region.bodies.indexOf(id)] = (mA + mB) * METALS.solar
  ignite(region, region.bodies.indexOf(id), 'pairs')
  attachPair(region, id, { regime: 'close', a0: 0.02, e: 0, mA, mB })
  for (let s = 0; s < 20000; s++) {
    region.step()
    const i = region.bodies.indexOf(id)
    const pair = pairRecordOf(region, id)
    if ((pair?.stage !== 'wdStar' && pair?.stage !== 'accreting') || (region.bodies.flags[i] & Flag.Giant) === 0) {
      continue
    }
    const facts = hostFacts(region, i, recordOf(region, id) as SystemRecord)
    if (facts === undefined) {
      break
    }
    const slots = facts.spec.planets.filter((p) => isCandidate(facts, p))
    return { dead: pair.deadA ? 'A' : 'B', regime: facts.pair?.regime ?? 'none', slots: slots.length, disagree: slots.filter((p) => modeAtAge(facts, p, facts.age) !== modeNow(stateNow(facts, p))).length }
  }
  return { dead: '-', regime: 'none', slots: 0, disagree: -1 }
}

describe('the pure light curve on a white dwarf with a living giant companion', () => {
  noWindHooks()

  test('gives every candidate slot its live mode whichever star died first, on a mid and a close display orbit', () => {
    expect(wdStarSlots(3, 34, 30)).toMatchObject({ dead: 'A', regime: 'mid', disagree: 0 })
    expect(wdStarSlots(3, 30, 34)).toMatchObject({ dead: 'B', regime: 'mid', disagree: 0 })
    expect(wdStarSlots(6, 34, 30)).toMatchObject({ dead: 'A', regime: 'close', slots: 2, disagree: 0 })
    expect(wdStarSlots(6, 30, 34)).toMatchObject({ dead: 'B', regime: 'close', slots: 2, disagree: 0 })
  })
})

describe('life entries hold their invariants', () => {
  test('the 0d09c47 fixture back-fills and runs on with every entry in order', () => {
    const region = openFixture()
    for (let i = 0; i < 600; i++) {
      region.step()
    }
    expect(invariantsOf(region)).toEqual([])
    for (let i = 0; i < 3000; i++) {
      region.step()
    }
    expect(invariantsOf(region)).toEqual([])
  }, 300_000)

  test('seed 2: a strict resume from an off-grid step (6,007) ends with the same bodies and life digest at 9,000, and every entry holds', () => {
    const banged = (): SimHost => {
      const host = new SimHost({ seed: 2, threads: 0 })
      host.handle({ type: 'command', command: { type: 'bang' } })
      return host
    }
    const straight = banged()
    while (straight.region.steps < 6007) {
      straight.region.step()
    }
    const save = deserialize(serialize(straight.takeSave(0)))
    while (straight.region.steps < 9000) {
      straight.region.step()
    }
    const resumed = new SimHost({ seed: 2, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    while (resumed.region.steps < 9000) {
      resumed.region.step()
    }
    expect(bodyStateHash(resumed.region.bodies)).toBe(bodyStateHash(straight.region.bodies))
    expect(lifeDigestOf(resumed.region)).toBe(lifeDigestOf(straight.region))
    expect(invariantsOf(straight.region)).toEqual([])
    expect(invariantsOf(resumed.region)).toEqual([])
  }, 300_000)
})
