import { describe, expect, test } from 'bun:test'
import { requestLookBack, trimEnded, worldDigestOf, worldsStateOf, worldStats, WORLD_ROW_NAMES } from '../src/features/worlds'
import { recordIdOf, recordOfCiv } from '../src/features/worlds/state'
import { RECORD_ID_BASE } from '../src/features/worlds/types'
import { STAGE } from '../src/systems/civ/config'
import { homeWorldLost } from '../src/systems/civ/hooks'
import { reseat, seatOf, worldSafe } from '../src/systems/civ/seat'
import { worldOf } from './helpers/civSim'
import { homeSetUp, plainTo, recordsOf } from './helpers/worldSim'

const TIMEOUT = 300_000
const STEPS = 900
const col = (name: (typeof WORLD_ROW_NAMES)[number]): number => WORLD_ROW_NAMES.indexOf(name)

/* LB-133: a people that loses its birth world and takes it back gets a fresh world record on it, chained to the ended one; the ended one is never reopened. */
function starPeople() {
  const { host } = homeSetUp()
  plainTo(host, host.region.steps + STEPS)
  const w = worldOf(host)
  const first = recordsOf(host).find((r) => w.civs[r.civ].stage >= STAGE.starfaring && w.civs[r.civ].stage !== STAGE.ended)!
  return { host, w, civ: w.civs[first.civ], first }
}

describe('a resettled birth world', () => {
  test('founds a fresh record chained to the ended one, which stays ended; the loss and the return found one each', () => {
    const { host, w, civ, first } = starPeople()
    const state = worldsStateOf(host.region)
    const year = w.civYear
    const before = state.records.length
    homeWorldLost(w, civ.id, year, null)
    w.script!(w, year, civ.id)
    expect(first.ended).toBe(year)
    expect(state.records.length).toBe(before)
    expect(worldStats(host.region).resettles).toBe(0)

    worldSafe(w, civ, year + 5, true)
    expect(seatOf(civ)).toEqual({ light: civ.home, slot: civ.slot })
    w.script!(w, year + 5, civ.id)
    expect(state.records.length).toBe(before + 1)
    const second = recordOfCiv(state, civ.id)!
    expect(second).not.toBe(first)
    expect([second.civ, second.rid, second.prev, second.ended]).toEqual([civ.id, RECORD_ID_BASE, recordIdOf(first), -1])
    expect([second.key.sysId, second.key.slot]).toEqual([first.key.sysId, first.key.slot])
    expect(second.world.queue[0][0]).toBe(year + 5)
    expect(second.world.queue[0][4]).toBe(civ.stage)
    expect(first.ended).toBe(year)
    expect(worldStats(host.region).resettles).toBe(1)

    w.script!(w, year + 6, civ.id)
    w.script!(w, year + 6)
    expect(state.records.length).toBe(before + 1)

    homeWorldLost(w, civ.id, year + 20, null)
    w.script!(w, year + 20, civ.id)
    expect(second.ended).toBe(year + 20)
    reseat(w, civ, { light: civ.home, slot: civ.slot }, year + 30)
    w.script!(w, year + 30)
    const third = recordOfCiv(state, civ.id)!
    expect([third.rid, third.prev, state.records.length]).toEqual([RECORD_ID_BASE + 1, RECORD_ID_BASE, before + 2])
    expect(worldStats(host.region).resettles).toBe(2)
  }, TIMEOUT)

  test('is told by the state alone, holds its land and people at the civ stage, and is kept with its chain', () => {
    const { host, w, civ, first } = starPeople()
    const state = worldsStateOf(host.region)
    const year = w.civYear
    homeWorldLost(w, civ.id, year, null)
    w.script!(w, year, civ.id)
    civ.seatLight = civ.home
    civ.seatSlot = civ.slot
    w.script!(w, year + 1)
    const second = recordOfCiv(state, civ.id)!
    expect(second.rid).toBe(RECORD_ID_BASE)
    plainTo(host, host.region.steps + 200)
    worldDigestOf(host.region)
    expect(second.world.stage).toBe(civ.stage)
    expect(second.world.countries.length).toBe(0)
    expect(second.world.cities.length).toBe(0)
    expect(Array.from(second.world.pop).reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
    expect(first.world.stage).toBe(STAGE.ended)
    expect(trimEnded(state, 0)).toBe(state.records.length - 1)
    expect(state.records).toContain(first)
    expect(state.records).toContain(second)
  }, TIMEOUT)

  test('ships the record id and the chain in the world rows, answers a look-back by id, and moves the digest', () => {
    const { host, w, civ, first } = starPeople()
    const state = worldsStateOf(host.region)
    const year = w.civYear
    homeWorldLost(w, civ.id, year, null)
    w.script!(w, year, civ.id)
    const lost = worldDigestOf(host.region)
    worldSafe(w, civ, year + 5, true)
    w.script!(w, year + 5, civ.id)
    const second = recordOfCiv(state, civ.id)!
    const digest = worldDigestOf(host.region)
    expect(digest).not.toBe(lost)
    second.rid = RECORD_ID_BASE + 7
    expect(worldDigestOf(host.region)).not.toBe(digest)
    second.rid = RECORD_ID_BASE
    requestLookBack(host.region, RECORD_ID_BASE)
    const frame = host.snapshot().frame
    const width = WORLD_ROW_NAMES.length
    const rows = state.records.map((_, k) => Array.from(frame.worldRows.slice(k * width, (k + 1) * width)))
    const of = (r: typeof first) => rows[state.records.indexOf(r)]
    expect(frame.worldRows.length).toBe(state.records.length * width)
    expect([of(first)[col('civ')], of(first)[col('rec')], of(first)[col('prev')], of(first)[col('ended')]]).toEqual([civ.id, civ.id, -1, year])
    expect([of(second)[col('civ')], of(second)[col('rec')], of(second)[col('prev')], of(second)[col('ended')]]).toEqual([civ.id, RECORD_ID_BASE, civ.id, -1])
    expect(frame.worldSnapCiv).toBe(RECORD_ID_BASE)
    expect(JSON.parse(new TextDecoder().decode(frame.worldSnapshots)).civ).toBe(RECORD_ID_BASE)
  }, TIMEOUT)
})
