import { describe, expect, test } from 'bun:test'
import { yearOfStep } from '../src/engine/civClock'
import { civDigestOf, civStateOf } from '../src/features/civs'
import { lifeDigestOf } from '../src/features/life'
import { SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { END, KEY } from '../src/systems/civ/config'
import { endCiv } from '../src/systems/civ/ends'
import { SEATLESS, seatOf } from '../src/systems/civ/seat'
import type { Civ, CivWorld } from '../src/systems/civ/types'
import { pushKey } from '../src/systems/civ/world'
import { LIFE_CAUSE, mindsFall, MINDS_RUNG, openLife, stalled, type LifeSlot } from '../src/systems/life'
import { SimHost } from '../src/worker/simHost'
import { FIXTURE_COARSE, openSave, settle, worldOf } from './helpers/civSim'

/* A home people that ends by its own hand or fades, still seated on the world it was born on, takes that world's minds one step down (LB-132 slice C); every other ending, and a people that is not on its birth world, changes nothing. */

const TIMEOUT = 300_000

interface Home {
  civ: Civ
  hostId: number
  record: SystemRecord
  entry: LifeSlot
}

function recordOf(host: SimHost, hostId: number): SystemRecord {
  const record = host.region.component<SystemRecord>(SYSTEM_COMPONENT).get(hostId)
  if (record === undefined) {
    throw new Error(`no record on ${hostId}`)
  }
  return record
}

const entryOn = (record: SystemRecord, slot: number): LifeSlot | undefined => record.life?.find((e) => e.slot === slot)

/* The live home peoples of the fixture whose birth world carries minds on the surface, seated on it. */
function homes(host: SimHost, w: CivWorld, climbs = false): Home[] {
  const state = civStateOf(host.region)
  const out: Home[] = []
  for (const id of w.live) {
    const civ = w.civs[id]
    const hostId = state.host[civ.home] ?? -1
    const seat = seatOf(civ)
    if (civ.parent >= 0 || civ.slot < 0 || hostId < 0 || seat.light !== civ.home || seat.slot !== civ.slot) {
      continue
    }
    const record = recordOf(host, hostId)
    const entry = entryOn(record, civ.slot)
    if (entry === undefined || entry.mode !== 1 || entry.rung !== MINDS_RUNG) {
      continue
    }
    if (!climbs || !stalled(mindsFall(entry), { seed: host.region.seed, sysId: record.sysId })) {
      out.push({ civ, hostId, record, entry })
    }
  }
  return out
}

function ready(climbs = false): { host: SimHost; w: CivWorld; found: Home[] } {
  const host = openSave(FIXTURE_COARSE)
  host.region.step()
  const w = worldOf(host)
  return { host, w, found: homes(host, w, climbs) }
}

const falls = (host: SimHost): { index: number; from: number; to: number; cause: number; mode: number }[] =>
  host.region.events
    .drain()
    .flatMap((event) => (event.type === 'lifeFell' ? [{ index: event.index, from: event.from, to: event.to, cause: event.cause, mode: event.mode }] : []))

function end(host: SimHost, w: CivWorld, civ: Civ, cause: number): void {
  expect(endCiv(w, civ, w.civYear, cause, true)).toBe(true)
  expect(host.region.civ).not.toBeNull()
}

describe('the minds rung falls one step', () => {
  test('on land to life on land, under ice to many-celled life, with a fresh draw and the same run', () => {
    const surface: LifeSlot = { ...openLife(2, 1, 5), rung: MINDS_RUNG, banked: 40, tries: 2, run: 3, nudges: 1 }
    expect(mindsFall(surface)).toEqual({ ...surface, rung: 6, banked: 0, tries: 3 })
    const ice: LifeSlot = { ...openLife(2, 2, 5), rung: MINDS_RUNG, banked: 40, tries: 0 }
    expect(mindsFall(ice)).toEqual({ ...ice, rung: 5, banked: 0, tries: 1 })
  })
})

describe('an ending on the birth world', () => {
  test('by its own hand or by fading lowers the entry, announces it, and stays out of the civ hooks', () => {
    const { host, w, found } = ready()
    expect(found.length).toBeGreaterThan(1)
    host.region.events.drain()
    const causes = [END.self, END.faded]
    for (const [k, cause] of causes.entries()) {
      const { civ, record, entry } = found[k]
      end(host, w, civ, cause)
      const next = entryOn(record, civ.slot) as LifeSlot
      expect(next).toEqual({ ...entry, rung: 6, banked: 0, tries: entry.tries + 1 })
      expect(next.run).toBe(entry.run)
      expect(falls(host).filter((f) => f.index === civ.slot)).toEqual([{ index: civ.slot, from: MINDS_RUNG, to: 6, cause: LIFE_CAUSE.peopleEnded, mode: 1 }])
    }
    host.region.step()
    settle(host)
    for (const k of [0, 1]) {
      expect(['seatLight', 'lostAt'].filter((key) => key in found[k].civ)).toEqual([])
    }
  }, TIMEOUT)

  test('the other causes, a seat away, no seat, a colony people and a world below minds change nothing', () => {
    const cases: { name: string; cause: number; setup?: (home: Home) => void }[] = [
      { name: 'other', cause: END.other },
      { name: 'cosmic', cause: END.cosmic },
      { name: 'worldLost', cause: END.worldLost },
      { name: 'universe', cause: END.universe },
      {
        name: 'seated away',
        cause: END.self,
        setup: ({ civ }) => {
          civ.seatLight = civ.home + 1
          civ.seatSlot = 0
        },
      },
      {
        name: 'seatless',
        cause: END.faded,
        setup: ({ civ }) => {
          civ.seatLight = SEATLESS
          civ.seatSlot = SEATLESS
        },
      },
      {
        name: 'colony',
        cause: END.self,
        setup: ({ civ }) => {
          civ.parent = 0
        },
      },
      {
        name: 'below minds',
        cause: END.self,
        setup: ({ civ, record }) => {
          record.life = (record.life ?? []).map((e) => (e.slot === civ.slot ? { ...e, rung: 6 } : e))
        },
      },
    ]
    for (const { name, cause, setup } of cases) {
      const { host, w, found } = ready()
      expect(found.length).toBeGreaterThan(0)
      setup?.(found[0])
      host.region.events.drain()
      const before = lifeDigestOf(host.region)
      end(host, w, found[0].civ, cause)
      expect({ name, same: lifeDigestOf(host.region) === before, falls: falls(host) }).toEqual({ name, same: true, falls: [] })
    }
  }, TIMEOUT)

  test('a record that predates life or a host that left changes nothing', () => {
    const first = ready()
    first.found[0].record.life = undefined
    first.host.region.events.drain()
    end(first.host, first.w, first.found[0].civ, END.self)
    expect(falls(first.host)).toEqual([])
    const second = ready()
    const gone = second.found[0]
    civStateOf(second.host.region).host[gone.civ.home] = -1
    const before = lifeDigestOf(second.host.region)
    end(second.host, second.w, gone.civ, END.self)
    expect({ same: lifeDigestOf(second.host.region) === before, falls: falls(second.host) }).toEqual({ same: true, falls: [] })
  }, TIMEOUT)
})

describe('a world that falls can found again', () => {
  test('the re-climb to minds founds a second people on the same slot, and a resume in the middle matches', () => {
    const { host, w, found } = ready(true)
    expect(found.length).toBeGreaterThan(0)
    const { civ, record, entry } = found[0]
    const slot = civ.slot
    end(host, w, civ, END.self)
    const fallen = entryOn(record, slot) as LifeSlot
    expect(fallen.rung).toBe(6)
    record.life = (record.life ?? []).map((e) => (e.slot === slot ? { ...fallen, banked: 1e9 } : e))
    const civs = w.civs.length
    const save = host.takeSave(0)
    const resumed = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    const rose = (h: SimHost): boolean =>
      h.region.events.drain().some((event) => event.type === 'lifeRose' && event.index === slot && event.to === MINDS_RUNG)
    for (const h of [host, resumed]) {
      for (let guard = 0; guard < 900 && !rose(h); guard++) {
        h.region.step()
      }
      h.region.step()
      h.region.step()
      settle(h)
    }
    expect(entryOn(recordOf(host, found[0].hostId), slot)?.rung).toBe(MINDS_RUNG)
    expect(entryOn(recordOf(host, found[0].hostId), slot)?.tries).toBe(entry.tries + 1)
    const second = worldOf(host)
    const again = second.civs.slice(civs).filter((c) => c.home === civ.home && c.slot === slot)
    expect(again).toHaveLength(1)
    expect(again[0]).toMatchObject({ parent: -1, run: civ.run + 1 })
    expect(again[0].id).not.toBe(civ.id)
    expect(civStateOf(host.region).runs[`${found[0].record.sysId}:${slot}`]).toBe(civ.run + 1)
    expect(lifeDigestOf(resumed.region)).toBe(lifeDigestOf(host.region))
    expect(civDigestOf(resumed.region)).toBe(civDigestOf(host.region))
  }, TIMEOUT)
})

describe('the clock held between two steps', () => {
  test('an ending key run between steps or at the start of the next step gives one life and civ digest, with the host read just after or just before it', () => {
    const { host, found } = ready(true)
    expect(found.length).toBeGreaterThan(0)
    const { civ, hostId } = found[0]
    const seed = host.region.seed
    const save = host.takeSave(0)
    const open = (): SimHost => new SimHost({ seed, threads: 0, resume: { snapshot: structuredClone(save.snapshot), host: save.host } })
    const probe = open()
    const base = probe.region.steps
    let readAt = -1
    let lifeAt = recordOf(probe, hostId).lifeAt
    for (let guard = 0; guard < 400 && readAt < 0; guard++) {
      probe.region.step()
      const now = recordOf(probe, hostId).lifeAt
      if (now !== lifeAt) {
        readAt = probe.region.steps
      }
      lifeAt = now
    }
    expect(readAt).toBeGreaterThan(base + 2)
    const verdicts: string[] = []
    for (const [name, key] of [['before the read', readAt], ['after the read', readAt + 1]] as const) {
      const year = Math.floor((yearOfStep(key - 1) + yearOfStep(key)) / 2)
      expect(year).toBeGreaterThan(yearOfStep(key - 1))
      expect(year).toBeLessThan(yearOfStep(key))
      const run = (paced: boolean): { life: string; civ: string; ended: boolean; rung: number } => {
        const h = open()
        while (h.region.steps < key - 1) {
          h.region.step()
        }
        const w = worldOf(h)
        const mine = w.civs[civ.id]
        mine.tpCount = Math.max(mine.tpCount, 3)
        pushKey(w, year, KEY.fade, mine.id)
        if (paced) {
          expect(h.civPacer.advanceTo(year + 1, false)).toBe(true)
          expect(w.civs[civ.id].ended).toBeGreaterThanOrEqual(0)
        } else {
          expect(w.civs[civ.id].ended).toBeLessThan(0)
        }
        for (let n = 0; n < 40; n++) {
          h.region.step()
        }
        const entry = entryOn(recordOf(h, hostId), civ.slot) as LifeSlot
        return { life: lifeDigestOf(h.region), civ: civDigestOf(h.region), ended: w.civs[civ.id].ended >= 0, rung: entry.rung }
      }
      const plain = run(false)
      const paced = run(true)
      verdicts.push(`${name}: ${plain.life === paced.life && plain.civ === paced.civ ? 'same' : 'DIFFERENT'}`)
      expect(plain.ended).toBe(true)
      expect(plain.rung).toBe(6)
      expect({ name, ...paced }).toEqual({ name, ...plain })
    }
    console.log(`pacing: ${verdicts.join(', ')}`)
  }, TIMEOUT)
})
