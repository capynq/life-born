import { describe, expect, test } from 'bun:test'
import { yearOfStep } from '../src/engine/civClock'
import { CIV, END, OPTION, STAGE, TP } from '../src/systems/civ/config'
import { endCiv, endUniverse } from '../src/systems/civ/ends'
import { galaxyMerged, homeWarning, homeWorldLost, hostLost, queueFound } from '../src/systems/civ/hooks'
import { advance, advanceSteps } from '../src/systems/civ/loop'
import { resolveTp } from '../src/systems/civ/outcomes'
import { findCluster, queueBreakaway } from '../src/systems/civ/split'
import { onLaunch } from '../src/systems/civ/stars'
import type { CivWorld } from '../src/systems/civ/types'
import { createWorld, loseLight } from '../src/systems/civ/world'
import { checkBooks, foundingPlan, galaxyGraph, injectStarfaring, queuePlan, STEPS_PER_MIN } from './helpers/civGraph'

const PHYSICS: readonly number[] = [END.worldLost, END.universe]

interface Tally {
  guards: number
  splitSizes: number[]
  relabelsPerYear: Map<number, number>
}

function watchTally(w: CivWorld): Tally {
  const tally: Tally = { guards: 0, splitSizes: [], relabelsPerYear: new Map() }
  w.sink = (kind, _civ, year, _a, b) => {
    if (kind === 'guard') {
      tally.guards++
    } else if (kind === 'split') {
      tally.splitSizes.push(b)
    } else if (kind === 'relabel') {
      tally.relabelsPerYear.set(year, (tally.relabelsPerYear.get(year) ?? 0) + 1)
    }
  }
  return tally
}

describe('the end rule', () => {
  test('over two synthetic galaxies to 75 min, no civ ends before its third tp except by physics', () => {
    let ended = 0
    for (const seed of [1, 2]) {
      const g = galaxyGraph(seed)
      const w = createWorld(seed, g, 33 * STEPS_PER_MIN - 5)
      const tally = watchTally(w)
      queuePlan(w, foundingPlan(seed, g), yearOfStep)
      for (let min = 35; min <= 75; min += 5) {
        advance(w, yearOfStep(min * STEPS_PER_MIN))
        expect(checkBooks(w)).toEqual([])
      }
      for (const civ of w.civs.filter((c) => c.ended >= 0)) {
        ended++
        if (!PHYSICS.includes(civ.cause)) {
          expect(civ.tpCount).toBeGreaterThanOrEqual(3)
        }
        expect(civ.tpCount).toBeLessThanOrEqual(6)
      }
      expect(tally.guards).toBe(0)
      for (const size of tally.splitSizes) {
        expect(size).toBeGreaterThanOrEqual(CIV.splitMin)
      }
      for (const n of tally.relabelsPerYear.values()) {
        expect(n).toBeLessThanOrEqual(CIV.splitBatch)
      }
    }
    expect(ended).toBeGreaterThan(10)
  }, 120_000)

  test('physics ending 1: a world lost before the leap ends its civ with fewer than three TPs', () => {
    const g = galaxyGraph(4, 200, 50)
    const w = createWorld(2, g, 0)
    queueFound(w, { light: 12, slot: 0, run: 0, ice: false }, w.civYear + 10)
    advance(w, w.civYear + 20)
    const civ = w.civs[0]
    expect(civ.stage).toBe(STAGE.rising)
    homeWorldLost(w, 0, w.civYear)
    expect(civ.stage).toBe(STAGE.ended)
    expect(civ.cause).toBe(END.worldLost)
    expect(civ.tpCount).toBe(0)
  })

  test('physics ending 2: a halted universe ends every live civ', () => {
    const g = galaxyGraph(4, 200, 50)
    const w = createWorld(2, g, 0)
    injectStarfaring(w, [0, 100], w.civYear)
    queueFound(w, { light: 12, slot: 0, run: 0, ice: false }, w.civYear + 10)
    advance(w, w.civYear + 20)
    endUniverse(w, w.civYear)
    expect(w.live).toEqual([])
    expect(w.civs.map((c) => c.cause)).toEqual([END.universe, END.universe, END.universe])
    expect(w.civs.map((c) => c.tpCount)).toEqual([2, 2, 0])
  })

  test('any other ending before the third tp becomes a dark age; a lost inward home opens the brink', () => {
    const g = galaxyGraph(4, 200, 50)
    const w = createWorld(2, g, 0)
    const [a, b] = injectStarfaring(w, [0, 100], w.civYear)
    const tally = watchTally(w)
    expect(endCiv(w, a, w.civYear, END.self)).toBe(false)
    expect(a.stage).toBe(STAGE.starfaring)
    expect(tally.guards).toBe(1)
    b.stage = STAGE.inward
    homeWorldLost(w, b.id, w.civYear)
    expect(b.tpState[TP.brink]).toBe(1)
    expect(b.tpCount).toBe(3)
    expect(b.stage).toBe(STAGE.inward)
  })

  test('a union the end rule refuses leaves the people standing and not joined; one it allows joins them', () => {
    const g = galaxyGraph(4, 200, 50)
    const w = createWorld(2, g, 0)
    const [a, b] = injectStarfaring(w, [0, 100], w.civYear)
    const meet = (tpCount: number): void => {
      a.tpCount = tpCount
      a.tpState[TP.contact] = 2
      a.tpCause[TP.contact] = b.id
      resolveTp(w, a, TP.contact, OPTION.union, w.civYear)
    }
    meet(2)
    expect({ ended: a.ended, joined: a.joined }).toEqual({ ended: -1, joined: -1 })
    meet(3)
    expect({ cause: a.cause, joined: a.joined }).toEqual({ cause: END.other, joined: b.id })
    expect(a.ended).toBeGreaterThanOrEqual(0)
    expect(checkBooks(w)).toEqual([])
  })
})

describe('ships and books', () => {
  test('a ship of a civ that ended in flight frees its target on arrival', () => {
    const g = galaxyGraph(8, 200, 50)
    const w = createWorld(3, g, 0)
    let hub = 0
    for (let i = 0; i < g.n; i++) {
      hub = g.nStart[i + 1] - g.nStart[i] > g.nStart[hub + 1] - g.nStart[hub] ? i : hub
    }
    const [civ] = injectStarfaring(w, [hub], w.civYear)
    for (let light = 0; light < g.n; light++) {
      if (light !== hub) {
        loseLight(w, light, w.civYear)
      }
    }
    onLaunch(w, civ, 0, w.civYear)
    const target = w.inbound.findIndex((c) => c === civ.id)
    expect(target).toBeGreaterThanOrEqual(0)
    civ.tpCount = 3
    expect(endCiv(w, civ, w.civYear, END.self)).toBe(true)
    advanceSteps(w, 20)
    expect(w.inbound[target]).toBe(-1)
    expect(w.lights.owner[target]).toBe(-1)
    expect(checkBooks(w)).toEqual([])
  })

  test('hooks: a dwarf host keeps the light, a lost host drops it and opens the crisis, a galaxy merger meets and warns', () => {
    const g = galaxyGraph(8, 200, 50)
    const galaxy = Int32Array.from({ length: g.n }, (_, i) => (i < 100 ? 0 : 1))
    const split = { ...g, galaxy, galaxySize: new Map([[0, 100], [1, 100]]) }
    const w = createWorld(3, split, 0)
    const [a, b] = injectStarfaring(w, [0, 150], w.civYear)
    const light = w.lights.light[w.lights.slotOf[a.capital] === 0 ? 1 : 0]
    const share = w.lights.share[w.lights.slotOf[light]]
    hostLost(w, light, true, w.civYear)
    expect(w.lights.share[w.lights.slotOf[light]]).toBeCloseTo(share * CIV.wdShare)
    hostLost(w, a.capital, false, w.civYear)
    expect(a.tpState[TP.crisis]).toBe(1)
    expect(a.lostHosts).toBe(1)
    homeWarning(w, b.id, w.civYear)
    expect(b.tpState[TP.crisis]).toBe(1)
    galaxyMerged(w, 1, 0, w.civYear)
    expect(b.galaxy).toBe(0)
    expect(a.tpState[TP.contact]).toBe(1)
    expect(b.tpState[TP.contact]).toBe(1)
    expect(checkBooks(w)).toEqual([])
  })
})

describe('breakaway bounds', () => {
  test('a breakaway takes at least 10 lights and relabels at most 8 per step', () => {
    const g = galaxyGraph(6, 400, 70)
    const w = createWorld(5, g, 0)
    const [parent] = injectStarfaring(w, [0], w.civYear)
    const tally = watchTally(w)
    const cluster = findCluster(w, parent, w.civYear)
    expect(cluster).not.toBeNull()
    expect(cluster!.length).toBeGreaterThanOrEqual(CIV.splitMin)
    queueBreakaway(w, parent, cluster!, w.civYear)
    const steps = Math.ceil(cluster!.length / CIV.splitBatch) + 3
    advanceSteps(w, steps)
    const child = w.civs[1]
    expect(child.parent).toBe(parent.id)
    expect(child.tpCount).toBe(2)
    expect(child.lights).toBe(cluster!.length)
    expect(parent.lights + child.lights).toBe(400)
    expect(Math.max(...tally.relabelsPerYear.values())).toBe(CIV.splitBatch)
    expect(tally.relabelsPerYear.size).toBeGreaterThanOrEqual(Math.ceil(cluster!.length / CIV.splitBatch))
  })

  test('no cluster under 10 lights', () => {
    const g = galaxyGraph(6, 30, 20)
    const w = createWorld(5, g, 0)
    const [civ] = injectStarfaring(w, [0, 1, 2], w.civYear)
    expect(civ.lights).toBeLessThan(2 * CIV.splitMin)
    expect(findCluster(w, civ, w.civYear)).toBeNull()
  })
})
