import { describe, expect, test } from 'bun:test'
import { serialize } from 'node:v8'
import { LIFE } from '../src/config'
import { actsDigestOf, actsFrame, actsOf, findCradle, type Cradle } from '../src/features/acts'
import { cradleSearch, wades } from '../src/features/acts/cradle'
import { CRADLE, CRADLE_STAGE } from '../src/features/acts/cradle.constants'
import { hostOfSys } from '../src/features/acts/state'
import { lifeDigestOf } from '../src/features/life'
import { lifeSlotNow } from '../src/features/life/impact'
import { civStateOf } from '../src/features/civs'
import { colonySlotOf } from '../src/features/civs/colony'
import { NO_ROGUE, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { Flag, Kind } from '../src/sim/bodies'
import { bodyStateHash } from '../src/sim/stateHash'
import { actRowsOf, ACTS_MAX, seedReach, seedWhy, type ActWhy } from '../src/systems/acts'
import { handReset, lifeDigest, lifeImpact, needOf, nextRung, openLife, passesRung, shiftMode, stepLadder, type LifeSlot, type LifeWorld } from '../src/systems/life'
import { seedLife, uncarried } from '../src/systems/lifeCarried'
import { openSimHost, SimHost } from '../src/worker/simHost'
import { STAGE } from '../src/systems/civ/config'
import { specFor } from '../src/systems/specMemo'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { FIXTURE_600, FIXTURE_MINDS, foundOnLivingSurface, openSave, settle, worldOf } from './helpers/civSim'

/* The pilot's seed (Story): life carried from an older universe takes a world with no life or only microbes, climbs fast to land, and is refused under ice, on dead worlds and where higher life or a people is. */

const TIMEOUT = 300_000
/* About 200 million years of game time. */
const SLEEP = 72

interface Target {
  sysId: number
  slot: number
}

/* A system of the fixture's seed that has planets and no star in the universe. */
const NOWHERE: Target = { sysId: Array.from({ length: 100 }, (_, k) => 900_000 + k).find((sysId) => specFor(2, sysId).planets.length > 0)!, slot: 0 }

/* The host of FIXTURE_600 with a wet world for the boots and no open sea on it. */
const DRY_HOST = 2834

function act(host: SimHost, target: Target, kind: 'seed' | 'burn' = 'seed', cell = 4160): void {
  host.handle({ type: 'command', command: { type: 'act', kind, sysId: target.sysId, slot: target.slot, cell, strength: 1 } })
  /* A key at the year the clock stands on runs when the clock next passes it. */
  host.region.step()
  settle(host)
}

const lastWhy = (host: SimHost): ActWhy | undefined => actsOf(host.region)?.rows.at(-1)?.why

function worldWith(host: SimHost, pick: (entry: LifeSlot) => boolean): Target {
  const { region } = host
  for (const [hostId, record] of region.component<SystemRecord>(SYSTEM_COMPONENT).entries()) {
    const i = region.bodies.indexOf(hostId)
    if (i < 0 || region.bodies.kind[i] !== Kind.Star) {
      continue
    }
    for (const stored of record.life ?? []) {
      const { there, entry } = lifeSlotNow(region, i, record, stored.slot)
      if (there && entry !== undefined && pick(entry)) {
        return { sysId: record.sysId, slot: stored.slot }
      }
    }
  }
  throw new Error('no such world')
}

/* A world whose record is behind the clock, made one draw from a people: reading it at the act is what raises them. */
function owedWorld(host: SimHost): Target {
  const { region } = host
  for (const [hostId, record] of region.component<SystemRecord>(SYSTEM_COMPONENT).entries()) {
    const i = region.bodies.indexOf(hostId)
    if (i < 0 || record.rogueIdx !== NO_ROGUE || (record.lifeAt ?? region.time) >= region.time) {
      continue
    }
    const found = record.life?.find(({ slot }) => {
      const { there, entry } = lifeSlotNow(region, i, { ...record }, slot)
      return there && entry !== undefined && entry.mode === 1 && entry.rung > 0 && entry.rung < 6
    })
    if (found !== undefined) {
      record.life = record.life!.map((e) => (e.slot === found.slot ? { ...e, rung: 6, banked: 1e12, carried: true, run: -1e6 } : e))
      return { sysId: record.sysId, slot: found.slot }
    }
  }
  throw new Error('no such world')
}

function run(host: SimHost, seconds: number): void {
  const until = host.region.epochTime() + seconds
  while (host.region.epochTime() < until - 1e-9) {
    host.region.step()
  }
}

function resumed(host: SimHost): SimHost {
  const save = structuredClone(host.takeSave(0))
  const opened = openSimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
  if (!opened.ok) {
    throw new Error(opened.reason)
  }
  return opened.host
}

const digests = (host: SimHost): string[] => [bodyStateHash(host.region.bodies), lifeDigestOf(host.region), actsDigestOf(host.region)]

const cradleOf = (host: SimHost): Cradle => findCradle(host.snapshot(0).frame, host.region.seed) as Cradle

describe('the seed rules', () => {
  test('a slot takes it, has it replaced, or refuses it', () => {
    expect([seedWhy(1, 0, false), seedWhy(1, 1, false), seedWhy(1, 5, false), seedWhy(1, 6, false), seedWhy(2, 1, false), seedWhy(0, 0, false), seedWhy(1, 0, true), seedWhy(1, 1, false, true), seedWhy(1, 6, false, true)]).toEqual(['took', 'replaced', 'replaced', 'higher', 'ice', 'dead', 'people', 'carried', 'carried'])
  })

  test('the patch grows with the rung and covers the world from land life', () => {
    const reach = [0, 1, 2, 3, 4, 5, 6, 7].map(seedReach)
    expect(reach.every((value, k) => k === 0 || value >= reach[k - 1])).toBe(true)
    expect(seedReach(6)).toBe(Math.PI)
  })

  const world: LifeWorld = { seed: 5, sysId: 9, a0: 30, w: 1, locked: false, flareFrom: LIFE.flareAge }

  test('carried life passes every draw, climbs faster up to land and is dropped with its last microbe', () => {
    const entry = seedLife(openLife(1, 1, 0)) as LifeSlot
    expect([entry.rung, entry.carried]).toEqual([1, true])
    const plain: LifeSlot = { ...entry, carried: undefined }
    for (let rung = 2; rung <= 6; rung++) {
      const step = nextRung(1, rung - 1)!
      expect(passesRung(world, entry, step)).toBe(true)
      expect(needOf(world, entry, step) * LIFE.carriedSpeed).toBeCloseTo(needOf(world, plain, step), 6)
    }
    const minds = nextRung(1, 6)!
    expect(needOf(world, entry, minds)).not.toBe(needOf(world, plain, minds))
    expect(needOf(world, entry, minds)).toBeGreaterThanOrEqual(LIFE.carriedMinds.build)
    const sterile = lifeImpact(entry, world, 4, 7)
    expect([sterile.rung, 'carried' in sterile]).toEqual([0, false])
    expect(seedLife(openLife(1, 2, 0))).toBeNull()
    expect(seedLife({ ...openLife(1, 1, 0), rung: 6 })).toBeNull()
    expect(seedLife(entry)).toBe(entry)
  })

  test('life that was there keeps how far it had come, and goes on faster', () => {
    for (let rung = 1; rung < 6; rung++) {
      const own: LifeSlot = { ...openLife(1, 1, 0), rung, banked: 12, tries: 3 }
      expect(seedLife(own)).toEqual({ ...own, tries: 4, carried: true })
    }
  })

  test('carried life shows in the digest and ends with its last microbe', () => {
    const entry = seedLife(openLife(1, 1, 0)) as LifeSlot
    const digestOf = (slot: LifeSlot): string => lifeDigest([{ sysId: 9, lifeAt: 0, life: [slot] }])
    expect(digestOf(entry)).not.toBe(digestOf({ ...entry, carried: undefined }))
    expect('carried' in shiftMode(entry, 0, 1)).toBe(false)
    expect('carried' in handReset(entry, 0)).toBe(false)
    expect(handReset(entry, 1).carried).toBe(true)
  })
})

describe('one long step of carried life', () => {
  const world: LifeWorld = { seed: 5, sysId: 9, a0: 30, w: 1, locked: false, flareFrom: LIFE.flareAge }
  const replay = (entry: LifeSlot, to: number, chunk: number): LifeSlot => {
    let at = entry
    for (let t = 0; t < to; t += chunk) {
      at = stepLadder(at, world, t, Math.min(to, t + chunk))
    }
    return at
  }

  test('reaches minds with no floor, and is an ordinary world from then on', () => {
    /* A grown system, past the hail of its youth. */
    const entry = seedLife(openLife(1, 1, 1000)) as LifeSlot
    const land = stepLadder(entry, world, 1000, 1072)
    expect([land.rung, land.carried]).toEqual([6, true])
    const risen = stepLadder(entry, world, 1000, 2500)
    expect([risen.rung, 'carried' in risen]).toEqual([7, false])
    expect(1500).toBeLessThan(LIFE.mindsFloor * 0.85)
  })

  test('equals many short ones', () => {
    const entry = seedLife(openLife(1, 1, 0)) as LifeSlot
    for (const to of [0.5, 2, 9, 40, 400]) {
      const whole = stepLadder(entry, world, 0, to)
      for (const chunk of [to / 3, to / 17]) {
        const parts = replay(entry, to, chunk)
        expect([parts.rung, parts.carried]).toEqual([whole.rung, true])
        expect(parts.banked).toBeCloseTo(whole.banked, 6)
      }
    }
  })
})

describe('the seed in the sim', () => {
  test(
    'each kind of world takes it or says why not',
    () => {
      const host = openSave(FIXTURE_MINDS)
      expect(actsOf(host.region)).toBeUndefined()
      expect(actsFrame(host.region)).toHaveLength(0)
      const bare = worldWith(host, (e) => e.mode === 1 && e.rung === 0)
      const heard: [number, ActWhy][] = []
      host.region.events.on('actDone', (e) => heard.push([e.seq, e.why]))
      act(host, bare)
      expect(lastWhy(host)).toBe('took')
      expect(actRowsOf(actsFrame(host.region))[0]).toMatchObject({ seq: 1, sysId: bare.sysId, slot: bare.slot, cell: 4160, kind: 'seed', took: true, why: 'took', rung: 1 })
      const sown = serialize(actsOf(host.region))
      act(host, bare, 'seed', 7)
      expect(serialize(actsOf(host.region))).toEqual(sown)
      expect(heard).toEqual([[1, 'took'], [0, 'carried']])
      act(host, worldWith(host, (e) => e.mode === 1 && e.rung > 0 && e.rung < 6 && e.carried !== true))
      expect(lastWhy(host)).toBe('replaced')
      const joined = actsOf(host.region)!.rows.at(-1)!
      const rungOfIt = (): number => actRowsOf(actsFrame(host.region)).find((row) => row.seq === joined.seq)!.rung
      expect(rungOfIt()).toBeGreaterThan(0)
      const { record } = hostOfSys(host.region, joined.sysId)!
      const { life } = record
      record.life = life!.map((entry) => (entry.slot === joined.slot ? uncarried(entry) : entry))
      expect(rungOfIt()).toBe(0)
      record.life = life
      act(host, worldWith(host, (e) => e.mode === 1 && e.rung >= 6))
      expect(['higher', 'people']).toContain(lastWhy(host) as string)
      act(host, worldWith(host, (e) => e.mode === 2))
      expect(lastWhy(host)).toBe('ice')
      act(host, worldWith(host, (e) => e.mode === 0))
      expect(lastWhy(host)).toBe('dead')
      act(host, NOWHERE)
      expect(lastWhy(host)).toBe('noWorld')
      expect(actsOf(host.region)!.rows.map((row) => row.took)).toEqual([true, true, false, false, false, false])
      const before = serialize(actsOf(host.region))
      act(host, bare, 'burn')
      act(host, bare, 'seed', -1)
      act(host, { sysId: bare.sysId, slot: 99 })
      act(host, { sysId: bare.sysId, slot: specFor(host.region.seed, bare.sysId).planets.length })
      act(host, { sysId: -1, slot: 0 })
      expect(serialize(actsOf(host.region))).toEqual(before)
    },
    TIMEOUT,
  )

  test(
    'a world with a people keeps them',
    () => {
      const host = openSave(FIXTURE_MINDS)
      foundOnLivingSurface(host)
      settle(host)
      const w = worldOf(host)
      const civ = w.civs.at(-1)!
      act(host, { sysId: w.graph.sys[civ.home], slot: civ.slot })
      expect(lastWhy(host)).toBe('people')
    },
    TIMEOUT,
  )

  test(
    'a settled light keeps the world its colony is on',
    () => {
      const host = openSave(FIXTURE_MINDS)
      foundOnLivingSurface(host)
      settle(host)
      const w = worldOf(host)
      const state = civStateOf(host.region)
      const civ = w.civs.at(-1)!
      const at = Array.from({ length: w.graph.n }, (_, light) => light).find((light) => light !== civ.home && w.lights.owner[light] < 0 && colonySlotOf(host.region, state, w, light, civ.id) >= 0)!
      const target = { sysId: w.graph.sys[at], slot: colonySlotOf(host.region, state, w, at, civ.id) }
      w.lights.owner[at] = civ.id
      act(host, target)
      expect(lastWhy(host)).toBe('people')
    },
    TIMEOUT,
  )

  test(
    'a people the act finds already risen is not lost over a save',
    () => {
      const host = openSave(FIXTURE_MINDS)
      host.region.step()
      const target = owedWorld(host)
      /* Saved right after the act, before a physics step would feed the civs. */
      host.handle({ type: 'command', command: { type: 'act', kind: 'seed', ...target, cell: 0, strength: 1 } })
      settle(host)
      expect(lastWhy(host)).toBe('higher')
      const other = resumed(host)
      for (let k = 0; k < 600; k++) {
        other.region.step()
      }
      const w = worldOf(other)
      expect(w.civs.some((c) => c.slot === target.slot && w.graph.sys[c.home] === target.sysId)).toBe(true)
    },
    TIMEOUT,
  )

  test(
    'the list stays bounded and drops the refused first',
    () => {
      const host = openSave(FIXTURE_600)
      const cradle = cradleOf(host)
      act(host, { sysId: cradle.sysId, slot: cradle.wet })
      for (let k = 0; k < ACTS_MAX + 4; k++) {
        act(host, NOWHERE)
      }
      const rows = actsOf(host.region)!.rows
      expect(rows).toHaveLength(ACTS_MAX)
      expect([rows[0].seq, rows[0].took, rows.at(-1)!.seq]).toEqual([1, true, ACTS_MAX + 5])
    },
    TIMEOUT,
  )

  test(
    'the cradle is the same every time, its wet world wakes green, and a save in the middle of the sleep changes nothing',
    () => {
      const host = openSave(FIXTURE_600)
      const cradle = cradleOf(host)
      expect(cradle).not.toBeNull()
      expect(cradleOf(openSave(FIXTURE_600))).toEqual(cradle)
      const plain = digests(host)
      act(host, { sysId: cradle.sysId, slot: cradle.wet })
      expect(actsDigestOf(host.region)).not.toBe(plain[2])
      expect(lifeDigestOf(host.region)).not.toBe(plain[1])
      run(host, SLEEP / 2)
      const other = resumed(host)
      expect(digests(other)).toEqual(digests(host))
      run(host, SLEEP / 2)
      run(other, SLEEP / 2)
      expect(digests(other)).toEqual(digests(host))
      expect(actRowsOf(actsFrame(host.region))[0].rung).toBeGreaterThanOrEqual(6)
    },
    TIMEOUT,
  )
})

describe('the run-up and the long sleep', () => {
  test('a frozen world has no sea to step into', () => {
    const rocky = Array.from({ length: 12 }, (_, sysId) => specFor(2, sysId + 1).planets.filter((p) => p.composition === 'rocky')).flat()
    const seas = (tempK: number): number => rocky.filter((planet) => wades(2, 1, planet, { cls: 'ocean', tempK }, 0)).length
    expect(seas(160)).toBe(0)
    expect(seas(288)).toBeGreaterThan(0)
  })

  test(
    'a star with a massive neighbour that would tear it is never the cradle',
    () => {
      const host = openSave(FIXTURE_600)
      const { frame } = host.snapshot(0)
      const cradle = cradleOf(host)
      const home = Array.from({ length: frame.count }, (_, i) => i).find((i) => frame.id[i] === cradle.hostId)!
      const near = Array.from({ length: frame.count }, (_, i) => i).find((i) => i !== home && frame.kind[i] === Kind.Star)!
      /* Every other star made a giant, so only this one can be chosen. */
      const flags = frame.flags.slice()
      flags.forEach((bits, i) => (flags[i] = i === home ? bits : bits | Flag.Giant))
      const x = frame.x.slice()
      const y = frame.y.slice()
      const mass = frame.mass.slice()
      expect(findCradle({ ...frame, flags }, host.region.seed)?.hostId).toBe(cradle.hostId)
      x[near] = x[home] + 0.01
      y[near] = y[home]
      mass[near] = mass[home] * 50
      expect(findCradle({ ...frame, flags, x, y, mass }, host.region.seed)).toBeNull()
    },
    TIMEOUT,
  )

  test(
    'a run that waits for a people ends when their world is lost',
    () => {
      const host = openSave(FIXTURE_600)
      host.handle({ type: 'setSpeed', speed: 1 })
      const cradle = cradleOf(host)
      const world = { sysId: cradle.sysId, slot: cradle.wet }
      host.handle({ type: 'command', command: { type: 'act', kind: 'seed', ...world, cell: 0, strength: 1 } })
      const from = host.snapshot(0).frame.worldYear
      const until = from + 2e9
      host.handle({ type: 'runTo', year: until, people: world })
      for (let k = 0; k < 20; k++) {
        host.advance(1000 / 60, Infinity)
      }
      expect(host.tempo.holding).toBe(false)
      const record = host.region.component<SystemRecord>(SYSTEM_COMPONENT).get(cradle.hostId)!
      record.life = record.life!.map((entry) => (entry.slot === world.slot ? { ...entry, mode: 0 as const, rung: 0, carried: undefined } : entry))
      const lost = host.snapshot(0).frame.worldYear
      for (let k = 0; !host.tempo.holding && k < 200; k++) {
        host.advance(1000 / 60, Infinity)
      }
      expect(host.tempo.holding).toBe(true)
      expect(host.snapshot(0).frame.worldYear - lost).toBeLessThan(1e7)
      host.handle({ type: 'runTo', year: until, yearsPerSecond: 1e8, people: world })
      expect(host.tempo.holding).toBe(true)

      host.handle({ type: 'runTo', year: until + 1e9, people: world })
      for (let k = 0; k < 20; k++) {
        host.advance(1000 / 60, Infinity)
      }
      expect(host.tempo.holding).toBe(false)
    },
    TIMEOUT,
  )

  test(
    'a world with no sea to step into is taken only at the last loosening',
    () => {
      const host = openSave(FIXTURE_600)
      const { frame } = host.snapshot(0)
      /* Every star but this one made a giant: a fixture host whose only world for the boots is dry. */
      const flags = frame.flags.map((bits, i) => (frame.id[i] === DRY_HOST ? bits : bits | Flag.Giant))
      const alone = (allowed: number) => findCradle({ ...frame, flags }, host.region.seed, allowed)
      expect(alone(CRADLE_STAGE.anyFuture)).toBeNull()
      expect(alone(CRADLE_STAGE.anySea)).toMatchObject({ hostId: DRY_HOST, stage: CRADLE_STAGE.anySea })
    },
    TIMEOUT,
  )

  test(
    'the search loosens with the years and says when to look again',
    () => {
      const host = openSave(FIXTURE_600)
      const { frame } = host.snapshot(0)
      const first = CRADLE.searchFrom
      const last = first + CRADLE.stageAfter[CRADLE_STAGE.anySea]
      expect(CRADLE.stageAfter).toHaveLength(CRADLE_STAGE.anySea + 1)
      expect(cradleSearch({ ...frame, worldYear: 0 }, host.region.seed)).toEqual({ cradle: null, next: first })
      const late = cradleSearch({ ...frame, worldYear: last }, host.region.seed)
      expect(late.cradle).toEqual(findCradle(frame, host.region.seed, CRADLE_STAGE.anySea))
      expect(late.next).toBeGreaterThan(last)
      const early = cradleSearch({ ...frame, worldYear: first }, host.region.seed)
      expect(early.cradle?.stage ?? CRADLE_STAGE.all).toBe(CRADLE_STAGE.all)
      expect(early.next).toBe(first + CRADLE.searchEvery)
    },
    TIMEOUT,
  )

  test(
    'a run that waits for a people stops at their first villages',
    () => {
      const host = openSave(FIXTURE_600)
      host.handle({ type: 'setSpeed', speed: 1 })
      host.handle({ type: 'setPace', scale: 1, player: false, now: true })
      const cradle = cradleOf(host)
      const world = { sysId: cradle.sysId, slot: cradle.wet }
      let founded = -1
      host.region.events.on('civFounded', (e) => {
        if (e.sysId === world.sysId && e.slot === world.slot && founded < 0) {
          founded = e.year
        }
      })
      host.handle({ type: 'command', command: { type: 'act', kind: 'seed', ...world, cell: 4160, strength: 1 } })
      const from = host.snapshot(0).frame.worldYear
      const until = from + 2e9
      host.handle({ type: 'runTo', year: until, people: world })
      while (!host.tempo.holding) {
        host.advance(1000 / 60, Infinity)
      }
      const woke = host.snapshot(0).frame.worldYear
      expect(founded).toBeGreaterThan(from)
      expect((founded - from) / YEARS_PER_GAME_SECOND).toBeLessThan(LIFE.mindsFloor * 0.85)
      expect(woke - founded).toBeLessThan(2e7)
      expect(woke).toBeLessThan(until)
      const w = worldOf(host)
      const civ = w.civs.find((c) => c.slot === world.slot && w.graph.sys[c.home] === world.sysId)
      expect(civ?.stage).toBe(STAGE.settled)
    },
    TIMEOUT,
  )
})
