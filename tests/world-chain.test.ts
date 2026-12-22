import { describe, expect, test } from 'bun:test'
import { compactEnded, setEndedKept, setWorldsBudget, setWorldsForced, trimEnded, worldDigestOf, worldsStateOf, WORLD_ROW_NAMES, type WorldRecord, type WorldsState } from '../src/features/worlds'
import { freshWorldsState } from '../src/features/worlds/state'
import { ENDED_WORLDS_KEPT } from '../src/features/worlds/types'
import { SNAP, WORLD } from '../src/systems/world/config'
import { LOOK_COLUMNS, lookOf, looksOf } from '../src/systems/world/looks'
import { ruinShown } from '../src/systems/world/ruins'
import { snapshotsOf } from '../src/systems/world/snapshot'
import { createWorldState } from '../src/systems/world/state'
import { SimHost } from '../src/worker/simHost'
import { WorldTablesStore } from '../src/worker/worldTables'
import { chainRun, chainStart, drive, end, FADE_STEPS, shapeOf } from './helpers/worldChain'
import { homeSetUp, pinsOf, plainTo, recordsOf } from './helpers/worldSim'

const TIMEOUT = 600_000
const KEPT = 2

function resumed(host: SimHost): SimHost {
  const save = host.takeSave(0)
  return new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
}

let plainRun: ReturnType<typeof chainRun> | undefined

function plain(): ReturnType<typeof chainRun> {
  plainRun ??= chainRun(KEPT)
  return plainRun
}

function record(civ: number, ended: number, prev?: number): WorldRecord {
  const key = { sysId: civ, slot: 0, seed: 1, cls: 'temperate', wet: 1, bare: 0, tempK: 280, under: 0 }
  const r: WorldRecord = { civ, key, decided: 0, ended, world: createWorldState(1, civ) }
  if (prev !== undefined) {
    r.prev = prev
  }
  return r
}

function stateOf(records: WorldRecord[]): WorldsState {
  const state = freshWorldsState()
  state.records = records
  return state
}

const idsOf = (state: WorldsState): number[] => state.records.map((r) => r.civ)

describe('the shared ruin rule', () => {
  test('a ruin is shown for ruinFadeYears after it fell, and not at that age', () => {
    expect(WORLD.ruinFadeYears).toBe(1e6)
    expect(ruinShown(500, 500)).toBe(true)
    expect(ruinShown(500, 500 + 1e6 - 1)).toBe(true)
    expect(ruinShown(500, 500 + 1e6)).toBe(false)
    expect(ruinShown(500, 5e9)).toBe(false)
  })
})

describe('trimming ended worlds', () => {
  test('with no chains the oldest ending goes first, ties to the lower civ id', () => {
    const state = stateOf([record(0, 50), record(1, 10), record(2, 30), record(3, -1), record(4, 30), record(5, 20)])
    expect(trimEnded(state, 3)).toBe(1)
    expect(idsOf(state)).toEqual([0, 2, 3, 4])
    const tied = stateOf([record(0, 50), record(1, 10), record(2, 30), record(3, -1), record(4, 30), record(5, 20)])
    expect(trimEnded(tied, 2)).toBe(1)
    expect(idsOf(tied)).toEqual([0, 3, 4])
  })

  test('a chain goes whole and oldest head first, so a record a kept one points to is never dropped', () => {
    const state = stateOf([record(0, 10), record(1, 20), record(2, 30), record(3, 50, 0)])
    trimEnded(state, 2)
    expect(idsOf(state)).toEqual([0, 3])
    const three = stateOf([record(0, 10), record(1, 40, 0), record(2, 45, 1), record(3, 20), record(4, 30)])
    trimEnded(three, 3)
    expect(idsOf(three)).toEqual([0, 1, 2])
    for (const r of three.records) {
      expect(r.prev === undefined || three.records.some((o) => o.civ === r.prev)).toBe(true)
    }
  })

  test('a chain with a living head is never dropped, even past the cap, and a trim with nothing to do is skipped', () => {
    const state = stateOf([record(0, 10), record(1, 20), record(2, -1, 1), record(3, 30)])
    expect(trimEnded(state, 1)).toBe(1)
    expect(idsOf(state)).toEqual([1, 2])
    state.records.push(record(4, 40))
    expect(trimEnded(state, 1)).toBe(1)
    expect(trimEnded(state, 1)).toBe(1)
    expect(idsOf(state)).toEqual([1, 2])
  })

  test('the real cap is the one measured: a cut-down record keeps its era book, about 9 KB, so 128 are kept', () => {
    expect(ENDED_WORLDS_KEPT).toBe(128)
  })
})

describe('a world after its people', () => {
  test('a second people is founded on the same world and points at the first, which stays in the book', () => {
    const run = plain()
    const at12 = run.checkpoints.find((c) => c.at === 12)!
    const second = at12.shape.find((s) => s.civ === 6)!
    expect(second.prev).toBe(0)
    expect(at12.shape.find((s) => s.civ === 0)!.ended).toBeGreaterThan(0)
    expect(at12.shape.filter((s) => s.civ !== 6).every((s) => s.prev === -1)).toBe(true)
  }, TIMEOUT)

  test('the trim keeps the chain: with a cap of 2 the oldest head goes first and the first people of home 0 stays beside its successor', () => {
    const { checkpoints } = plain()
    const ids = (at: number): number[] => checkpoints.find((c) => c.at === at)!.shape.map((s) => s.civ)
    expect(ids(12)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(ids(21)).toEqual([0, 2, 3, 4, 5, 6])
    expect(ids(40)).toEqual([0, 3, 4, 5, 6])
    expect(checkpoints.at(-1)!.shape.map((s) => s.civ)).toEqual([0, 3, 4, 5, 6])
  }, TIMEOUT)

  test('ended worlds are cut down a million years after their ending and not before, whatever the schedule', () => {
    const { checkpoints, start } = plain()
    const first = checkpoints.find((c) => c.at === 12)!
    expect(first.shape.find((s) => s.civ === 0)!.compact).toBe(true)
    expect(first.shape.find((s) => s.civ === 1)!.compact).toBe(false)
    const last = checkpoints.at(-1)!
    expect(last.shape.filter((s) => s.ended >= 0).every((s) => s.compact)).toBe(true)
    expect(last.shape.filter((s) => s.ended < 0).every((s) => !s.compact)).toBe(true)
    expect(start).toBeGreaterThan(0)
    expect(FADE_STEPS).toBeGreaterThan(1)
  }, TIMEOUT)

  test('a compacted world keeps its log and pictures and nothing else', () => {
    const { host } = plain()
    const first = recordsOf(host).find((r) => r.civ === 0)!
    expect(first.compact).toBe(true)
    expect(first.world.cities).toEqual([])
    expect(first.world.countries).toEqual([])
    expect(first.world.wars).toEqual([])
    expect(first.world.pop.length).toBe(0)
    expect(first.world.owner.length).toBe(0)
    expect(first.world.log.length).toBeGreaterThan(0)
    expect(first.world.snaps.era.length + first.world.snaps.keys.length).toBeGreaterThan(0)
    expect(compactEnded(worldsStateOf(host.region), Infinity)).toBeUndefined()
  }, TIMEOUT)
})

describe('one digest whatever the schedule', () => {
  test('1 tick a step, unlimited, forced, and the watch moving, give the plain run at every checkpoint', () => {
    const { checkpoints } = plain()
    const arms: Record<string, Parameters<typeof chainRun>[1]> = {
      one: (host) => setWorldsBudget(host.region, 1),
      unlimited: (host) => setWorldsBudget(host.region, Infinity),
      forced: (host) => setWorldsForced(host.region, true),
    }
    for (const [name, prepare] of Object.entries(arms)) {
      const run = chainRun(KEPT, prepare)
      expect({ name, checks: run.checkpoints }).toEqual({ name, checks: checkpoints })
    }
    const watched = chainRun(KEPT, undefined, (host, homes, at) => {
      const home = homes[at % homes.length]
      host.handle({ type: 'watchWorld', world: at % 5 === 4 ? null : { sysId: home.sysId, slot: home.slot } })
    })
    expect(watched.checkpoints).toEqual(checkpoints)
  }, TIMEOUT)

  test('a save and resume before the threshold, between two endings and after the last, gives the plain run', () => {
    const { checkpoints } = plain()
    for (const from of [19, 30, 60]) {
      const lead = chainStart(KEPT)
      const before = drive(lead.host, lead.homes, lead.start, 0, from)
      const back = resumed(lead.host)
      setEndedKept(back.region, KEPT)
      const after = drive(back, lead.homes, lead.start, from)
      expect({ from, checks: [...before, ...after] }).toEqual({ from, checks: checkpoints })
    }
  }, TIMEOUT)
})

describe('the digest', () => {
  test('covers the link and the cut-down mark', () => {
    const { host } = plain()
    const records = recordsOf(host)
    const base = worldDigestOf(host.region)
    const second = records.find((r) => r.civ === 6)!
    const live = records.find((r) => r.civ === 3)!
    second.prev = 99
    expect(worldDigestOf(host.region)).not.toBe(base)
    second.prev = 0
    expect(worldDigestOf(host.region)).toBe(base)
    live.compact = true
    expect(worldDigestOf(host.region)).not.toBe(base)
    delete live.compact
    expect(worldDigestOf(host.region)).toBe(base)
  }, TIMEOUT)
})

describe('the frame tables', () => {
  test('a row carries the link and the cut-down bit; a cut-down world ships its log and pictures and no countries, cities or regions', () => {
    const { host, homes } = chainRun(ENDED_WORLDS_KEPT)
    const names = WORLD_ROW_NAMES
    const width = names.length
    expect(names.slice(-4)).toEqual(['prev', 'fallAt', 'fallEra', 'rec'])
    const rowsOf = (): Map<number, Record<string, number>> => {
      const rows = host.snapshot().frame.worldRows
      const out = new Map<number, Record<string, number>>()
      for (let o = 0; o + width <= rows.length; o += width) {
        const row: Record<string, number> = {}
        names.forEach((name, k) => (row[name] = rows[o + k]))
        out.set(row.civ, row)
      }
      return out
    }
    host.region.step()
    const rows = rowsOf()
    expect(rows.get(6)!.prev).toBe(0)
    expect(rows.get(0)!.prev).toBe(-1)
    expect(rows.get(3)!.prev).toBe(-1)
    for (const civ of [0, 1, 2]) {
      const row = rows.get(civ)!
      expect({ civ, cut: (row.bits & 16) === 16, countries: row.countries, cities: row.cities, ruins: row.ruins, pop: row.pop }).toEqual({ civ, cut: true, countries: 0, cities: 0, ruins: 0, pop: 0 })
    }
    expect(rows.get(3)!.bits & 16).toBe(0)
    expect(rows.get(3)!.cities).toBeGreaterThan(0)
    host.handle({ type: 'watchWorld', world: { sysId: homes[1].sysId, slot: homes[1].slot } })
    host.handle({ type: 'worldLookBack', civ: 1 })
    const frame = host.snapshot().frame
    const store = new WorldTablesStore()
    store.take(frame)
    expect(frame.worldDetailCiv).toBe(1)
    expect([frame.worldRegions.length, frame.worldCountries.length, frame.worldCities.length, frame.worldWars.length]).toEqual([0, 0, 0, 0])
    expect(frame.worldLog.length).toBeGreaterThan(0)
    expect(store.detail?.civ).toBe(1)
    expect(store.snapshots?.civ).toBe(1)
    expect(store.snapshots?.snaps.length).toBeGreaterThan(0)
    expect(shapeOf(host).find((s) => s.civ === 1)!.compact).toBe(true)
    expect(pinsOf(host).worlds).not.toBe('none')
  }, TIMEOUT)
})

describe('the country table of an ended world', () => {
  function lookBackOf(host: SimHost, home: { sysId: number; slot: number }, civ: number): { civ: number; snaps: unknown[]; looks: number[][] } {
    host.handle({ type: 'watchWorld', world: { sysId: home.sysId, slot: home.slot } })
    host.handle({ type: 'worldLookBack', civ })
    const store = new WorldTablesStore()
    store.take(host.snapshot().frame)
    return store.snapshots!
  }

  test('its rows survive the freeze and the cut-down unchanged, come back through the look-back answer each time, and cost a few hundred bytes', () => {
    const { host, homes } = homeSetUp()
    plainTo(host, host.region.steps + 900)
    const record = recordsOf(host)[1]
    expect(record.world.countries.length).toBeGreaterThan(1)
    expect(record.world.looks).toBeUndefined()
    const live = record.world.countries.map(lookOf)
    expect(lookBackOf(host, homes[1], 1).looks).toEqual(live)
    end(host, 1)
    for (let n = 0; n < 4; n++) {
      host.region.step()
    }
    worldDigestOf(host.region)
    expect(record.compact).toBeUndefined()
    const frozen = looksOf(record.world)
    expect(frozen.map((row) => row.length)).toEqual(frozen.map(() => LOOK_COLUMNS))
    expect(frozen.map((row) => row[0])).toEqual(record.world.countries.map((c) => c.id))
    expect(lookBackOf(host, homes[1], 1).looks).toEqual(frozen)
    for (let n = 0; n < 14; n++) {
      host.region.step()
    }
    worldDigestOf(host.region)
    expect(record.compact).toBe(true)
    expect(record.world.countries).toEqual([])
    expect(record.world.looks).toEqual(frozen)
    expect(lookBackOf(host, homes[1], 1).looks).toEqual(frozen)
    expect(JSON.stringify(record.world.looks).length).toBeLessThan(40 * frozen.length + 2)
    expect(compactEnded(worldsStateOf(host.region), Infinity)).toBeUndefined()
    expect(record.world.looks).toEqual(frozen)
  }, TIMEOUT)

  test('the worlds digest covers them, and a save taken after the cut-down resumes with the same rows', () => {
    const { host } = plain()
    const first = recordsOf(host).find((r) => r.civ === 0)!
    const rows = first.world.looks!
    expect(rows.length).toBeGreaterThan(0)
    const base = worldDigestOf(host.region)
    rows[0][1] += 1
    expect(worldDigestOf(host.region)).not.toBe(base)
    rows[0][1] -= 1
    expect(worldDigestOf(host.region)).toBe(base)
    const back = resumed(host)
    expect(recordsOf(back).find((r) => r.civ === 0)!.world.looks).toEqual(rows)
    expect(worldDigestOf(back.region)).toBe(base)
  }, TIMEOUT)
})

describe('the look-back of an ended world', () => {
  test('an ended record and its compacted self list every era picture it had at the end, the keyframes aside', () => {
    const { host, homes } = homeSetUp()
    plainTo(host, host.region.steps + 900)
    const record = recordsOf(host)[1]
    const keysBefore = record.world.snaps.keys.length
    expect(keysBefore).toBeGreaterThan(0)
    const eras = record.world.snaps.era.length
    end(host, 1)
    for (let n = 0; n < 4; n++) {
      host.region.step()
    }
    worldDigestOf(host.region)
    expect(record.compact).toBeUndefined()
    const book = snapshotsOf(record.world).map((s) => s.data)
    expect(record.world.snaps.keys).toEqual([])
    expect(book.length).toBeGreaterThan(eras)
    expect(record.world.snaps.era.some((s) => s.kind === SNAP.end)).toBe(true)
    const lookBack = (): string[] => {
      host.handle({ type: 'watchWorld', world: { sysId: homes[1].sysId, slot: homes[1].slot } })
      host.handle({ type: 'worldLookBack', civ: 1 })
      const store = new WorldTablesStore()
      store.take(host.snapshot().frame)
      return (store.snapshots?.snaps ?? []).map((s) => s.data)
    }
    expect(lookBack()).toEqual(book)
    for (let n = 0; n < 14; n++) {
      host.region.step()
    }
    worldDigestOf(host.region)
    expect(record.compact).toBe(true)
    expect(lookBack()).toEqual(book)
  }, TIMEOUT)
})
