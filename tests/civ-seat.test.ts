import { describe, expect, test } from 'bun:test'
import { yearOfStep } from '../src/engine/civClock'
import { BRINK_CAUSE, CIV, END, LIGHT_FLAG, STAGE, TP } from '../src/systems/civ/config'
import { homeWorldLost, queueFound } from '../src/systems/civ/hooks'
import { advance } from '../src/systems/civ/loop'
import { PATTERN } from '../src/systems/civ/patterns'
import { LOSS, lossBranch, lossCrisis, reseat, seatOf, worldSafe } from '../src/systems/civ/seat'
import type { Civ, CivWorld } from '../src/systems/civ/types'
import { claimLight, createWorld, loseLight } from '../src/systems/civ/world'
import { foundingPlan, galaxyGraph, injectStarfaring, queuePlan, STEPS_PER_MIN } from './helpers/civGraph'

/* The civ home rules (P2a, powers design 2.4) on the pure model: each row of the loss table, the crisis tag both ways, the seat pinning the capital, losing the seat's light, re-seat and return, and the founding guard. */

const LAZY = ['seatLight', 'seatSlot', 'lostLight', 'lostSlot', 'lostAt']

function twoCivs(): { w: CivWorld; a: Civ; b: Civ } {
  const w = createWorld(2, galaxyGraph(4, 200, 50), 0)
  const [a, b] = injectStarfaring(w, [0, 100], w.civYear)
  return { w, a, b }
}

function otherLight(w: CivWorld, civ: Civ): number {
  for (let s = 0; s < w.lights.count; s++) {
    if (w.lights.civ[s] === civ.id && w.lights.light[s] !== civ.home) {
      return w.lights.light[s]
    }
  }
  throw new Error('civ holds one light')
}

const capitalFlag = (w: CivWorld, light: number): number => w.lights.flags[w.lights.slotOf[light]] & LIGHT_FLAG.capital

describe('losing the seat world', () => {
  test('a home-stage civ ends, a physics ending', () => {
    const w = createWorld(2, galaxyGraph(4, 200, 50), 0)
    queueFound(w, { light: 12, slot: 0, run: 0, ice: false }, w.civYear + 10)
    advance(w, w.civYear + 20)
    const civ = w.civs[0]
    expect(lossBranch(civ, null)).toBe(LOSS.ends)
    homeWorldLost(w, civ.id, w.civYear)
    expect({ stage: civ.stage, cause: civ.cause }).toEqual({ stage: STAGE.ended, cause: END.worldLost })
    expect(LAZY.filter((key) => key in civ)).toEqual([])
  })

  test('an inward civ: the brink turning point with cause home, then seatless with its world recorded', () => {
    const { w, b } = twoCivs()
    b.stage = STAGE.inward
    expect(lossBranch(b, null)).toBe(LOSS.brink)
    homeWorldLost(w, b.id, w.civYear)
    expect({ brink: b.tpState[TP.brink], cause: b.tpCause[TP.brink] }).toEqual({ brink: 1, cause: BRINK_CAUSE.home })
    expect({ seat: seatOf(b).light, lost: [b.lostLight, b.lostSlot, b.lostAt] }).toEqual({ seat: -1, lost: [b.home, b.slot, w.civYear] })
  })

  test('an inward civ with its brink pending: nothing more; one that endured ends by its fall cause', () => {
    const { w, a, b } = twoCivs()
    a.stage = STAGE.inward
    a.tpState[TP.brink] = 1
    a.tpCount = 3
    expect(lossBranch(a, null)).toBe(LOSS.brinkPending)
    homeWorldLost(w, a.id, w.civYear)
    expect(a.stage).toBe(STAGE.inward)
    expect(a.seatLight).toBe(-1)
    b.stage = STAGE.inward
    b.endured = 1
    b.tpCount = 3
    expect(lossBranch(b, null)).toBe(LOSS.inwardEnds)
    homeWorldLost(w, b.id, w.civYear)
    expect(b.stage).toBe(STAGE.ended)
    expect(b.cause).not.toBe(END.worldLost)
    expect(b.lostAt).toBeUndefined()
  })

  test('an inward civ with fewer than two turning points gets a dark age', () => {
    const { w, a } = twoCivs()
    a.stage = STAGE.inward
    a.tpCount = 1
    expect(lossBranch(a, null)).toBe(LOSS.darkAge)
    homeWorldLost(w, a.id, w.civYear)
    expect(a.pattern).toBe(PATTERN.darkAge)
    expect(a.tpState[TP.brink]).toBe(0)
  })

  test('a starfaring civ with a candidate moves its seat and capital, pays P and K, and meets the crisis once', () => {
    const { w, a } = twoCivs()
    const to = otherLight(w, a)
    const { P, K } = a
    const seat = { light: to, slot: 2 }
    expect(lossBranch(a, seat)).toBe(LOSS.seatMoves)
    expect(lossCrisis(a, LOSS.seatMoves)).toBe(true)
    const year = w.civYear
    homeWorldLost(w, a.id, year, seat)
    expect(seatOf(a)).toEqual(seat)
    expect({ capital: a.capital, oldFlag: capitalFlag(w, a.home), newFlag: capitalFlag(w, to) }).toEqual({ capital: to, oldFlag: 0, newFlag: LIGHT_FLAG.capital })
    expect([a.P, a.K]).toEqual([P * CIV.seatLossP, K * CIV.seatLossK])
    expect(a.tpState[TP.crisis]).toBe(1)
    expect([a.lostLight, a.lostSlot, a.lostAt]).toEqual([a.home, a.slot, year])
    expect(lossCrisis(a, lossBranch(a, null))).toBe(false)
    a.tpState[TP.crisis] = 3
    const second = otherLight(w, a) === to ? a.home : otherLight(w, a)
    homeWorldLost(w, a.id, year, { light: second, slot: 1 })
    expect(a.tpState[TP.crisis]).toBe(3)
    expect([a.lostLight, a.lostSlot]).toEqual([to, 2])
  })

  test('a starfaring civ with no candidate is seatless and keeps its lights; a gone world is not recorded', () => {
    const { w, a, b } = twoCivs()
    const lights = a.lights
    expect(lossBranch(a, null)).toBe(LOSS.seatless)
    homeWorldLost(w, a.id, w.civYear)
    expect({ seat: a.seatLight, lights: a.lights, stage: a.stage, crisis: a.tpState[TP.crisis] }).toEqual({ seat: -1, lights, stage: STAGE.starfaring, crisis: 1 })
    expect(lossBranch(a, null)).toBe(LOSS.none)
    homeWorldLost(w, b.id, w.civYear, null, true)
    expect({ seat: b.seatLight, lost: b.lostAt }).toEqual({ seat: -1, lost: undefined })
  })
})

describe('the seat after a move', () => {
  test('pins the capital through gains, and losing its light leaves the civ seatless', () => {
    const { w, a, b } = twoCivs()
    const to = otherLight(w, a)
    homeWorldLost(w, a.id, w.civYear, { light: to, slot: 1 })
    const gain = otherLight(w, b)
    loseLight(w, gain, w.civYear)
    claimLight(w, a, gain, w.civYear)
    expect(a.capital).toBe(to)
    loseLight(w, to, w.civYear)
    expect(a.seatLight).toBe(-1)
    expect(a.capital).not.toBe(to)
    expect(a.lostLight).toBe(a.home)
  })

  test('re-seat takes a found seat with no penalty; the return seats the birth world when it has life', () => {
    const { w, a } = twoCivs()
    homeWorldLost(w, a.id, w.civYear)
    const { P, K } = a
    const to = otherLight(w, a)
    reseat(w, a, { light: to, slot: 1 }, w.civYear)
    expect({ seat: seatOf(a), capital: a.capital, P: a.P, K: a.K }).toEqual({ seat: { light: to, slot: 1 }, capital: to, P, K })
    worldSafe(w, a, w.civYear, false)
    expect({ lostAt: a.lostAt, seat: seatOf(a).light }).toEqual({ lostAt: -1, seat: to })
    a.lostAt = w.civYear
    worldSafe(w, a, w.civYear, true)
    expect({ lostAt: a.lostAt, seat: seatOf(a), capital: a.capital }).toEqual({ lostAt: -1, seat: { light: a.home, slot: a.slot }, capital: a.home })
  })
})

describe('no second civ on a claimed world', () => {
  test('a minds arrival on a live civ\'s birth world, seat or waiting lost world founds nothing', () => {
    const { w, a, b } = twoCivs()
    const to = otherLight(w, a)
    homeWorldLost(w, a.id, w.civYear, { light: to, slot: 3 })
    const births = w.births.length
    queueFound(w, { light: a.home, slot: a.slot, run: 2, ice: false }, w.civYear + 1)
    queueFound(w, { light: to, slot: 3, run: 1, ice: false }, w.civYear + 1)
    queueFound(w, { light: b.home, slot: b.slot, run: 2, ice: false }, w.civYear + 1)
    expect(w.births.length).toBe(births)
    queueFound(w, { light: to, slot: 4, run: 1, ice: false }, w.civYear + 1)
    expect(w.births.length).toBe(births + 1)
  })
})

describe('a civ that never loses its world', () => {
  test('keeps no seat field, so its digest is the one it had', () => {
    const g = galaxyGraph(1)
    const w = createWorld(1, g, 33 * STEPS_PER_MIN - 5)
    queuePlan(w, foundingPlan(1, g), yearOfStep)
    advance(w, yearOfStep(60 * STEPS_PER_MIN))
    expect(w.civs.length).toBeGreaterThan(10)
    expect(w.civs.filter((civ) => LAZY.some((key) => key in civ)).map((civ) => civ.id)).toEqual([])
  }, 120_000)
})
