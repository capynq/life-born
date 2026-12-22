import { describe, expect, test } from 'bun:test'
import { worldsStateOf } from '../src/features/worlds'
import { recordOfCiv } from '../src/features/worlds/state'
import { STAGE } from '../src/systems/civ/config'
import { homeWorldLost } from '../src/systems/civ/hooks'
import { seatOf, worldSafe } from '../src/systems/civ/seat'
import { TRIP_OUTCOME } from '../src/systems/civ/trips.constants'
import { atYear, tripScene, watcherOf } from './helpers/tripScene'

const TIMEOUT = 300_000

/* The seat rule for trips (LB-133): the worker's rows follow the civ model's seat (seatLight, seatSlot), never a world record. A people that lost its birth world and resettled it lives there again, while the world record it lost stays ended (the worlds feature reads a seat away from the birth world as an ending and founds a fresh record on the resettle, chained to the ended one), so the page must not read an ended record as "nobody lives here" without the civ's seat. */
describe('trips from a seat whose world record has ended', () => {
  test('a loss and a resettle of the birth world: the record stays ended and a fresh one follows it, the people seated there again have trips; while seatless or seated elsewhere there are none', () => {
    const s = tripScene(STAGE.starfaring)
    const { civ, w } = s
    civ.seatLight = undefined
    civ.seatSlot = undefined
    const year = s.w.civYear
    atYear(s.host, year)
    const watch = watcherOf(s)
    watch.refresh(s.host.region, new Float64Array(0))
    expect(watch.trips.length).toBeGreaterThan(0)
    const record = recordOfCiv(worldsStateOf(s.host.region), civ.id)!
    expect(record.ended).toBe(-1)

    homeWorldLost(w, civ.id, year + 1, null)
    expect(seatOf(civ).light).toBe(-1)
    w.script!(w, year + 1, civ.id)
    expect(record.ended).toBe(year + 1)
    atYear(s.host, year + 2)
    watch.refresh(s.host.region, new Float64Array(0))
    expect(watch.trips.filter((t) => t.outcome === TRIP_OUTCOME.flying && t.depart > year + 2)).toEqual([])

    worldSafe(w, civ, year + 3, true)
    expect(seatOf(civ)).toEqual({ light: s.light, slot: civ.slot })
    w.script!(w, year + 3, civ.id)
    expect(record.ended).toBe(year + 1)
    const fresh = recordOfCiv(worldsStateOf(s.host.region), civ.id)!
    expect([fresh === record, fresh.ended, fresh.prev]).toEqual([false, -1, civ.id])
    atYear(s.host, year + 6)
    watch.refresh(s.host.region, new Float64Array(0))
    expect(watch.trips.some((t) => t.civ === civ.id && t.depart > year + 3)).toBe(true)
  }, TIMEOUT)

  test('a people seated on another world sends nothing from its ended birth world', () => {
    const s = tripScene(STAGE.starfaring)
    const { civ } = s
    const year = s.w.civYear
    civ.seatLight = s.light + 1
    civ.seatSlot = 0
    atYear(s.host, year)
    const watch = watcherOf(s)
    watch.refresh(s.host.region, new Float64Array(0))
    expect(watch.trips.filter((t) => t.depart > year)).toEqual([])
  }, TIMEOUT)
})
