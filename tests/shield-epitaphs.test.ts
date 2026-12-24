import { describe, expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { CivShields } from '../src/app/civShields'
import { yearOfStep } from '../src/engine/civClock'
import { CIV_EPITAPH_COLUMNS, civFrame } from '../src/features/civs'
import { epitaphsOf } from '../src/features/civs/frame'
import { END, STAGE } from '../src/systems/civ/config'
import { endCiv } from '../src/systems/civ/ends'
import { startInward, startStarfaring } from '../src/systems/civ/home'
import { queueFound } from '../src/systems/civ/hooks'
import { advance } from '../src/systems/civ/loop'
import { queueBreakaway } from '../src/systems/civ/split'
import type { Civ } from '../src/systems/civ/types'
import { createWorld } from '../src/systems/civ/world'
import type { ShieldLook } from '../src/ui/shieldPixels'
import { allocateFrame, fillFrame, nextPowerOfTwo } from '../src/worker/frameData'
import { SimHost } from '../src/worker/simHost'
import { foundingPlan, galaxyGraph, queuePlan, STEPS_PER_MIN } from './helpers/civGraph'
import { FIXTURE_COARSE, foundTestCivs, openSave, worldOf } from './helpers/civSim'

const rowsOf = (table: Float64Array): number[][] => Array.from({ length: table.length / CIV_EPITAPH_COLUMNS }, (_, k) => [...table.subarray(k * CIV_EPITAPH_COLUMNS, (k + 1) * CIV_EPITAPH_COLUMNS)])
const originOf = (row: number[]): number[] => row.slice(6, 11)

describe('what an epitaph keeps of where a people came from', () => {
  test('the origin its people was born with, and whether it ever stood among the stars, for every people a long history ends', () => {
    const graph = galaxyGraph(5, 600, 90)
    const w = createWorld(3, graph, 33 * STEPS_PER_MIN - 5)
    queuePlan(w, foundingPlan(3, graph, 80, 33, 90), yearOfStep)
    const born = new Map<number, number[]>()
    const stars = new Set<number>()
    let steppedBack = 0
    w.sink = () => {
      steppedBack += w.civs.filter((civ) => stars.has(civ.id) && civ.stage !== STAGE.starfaring && civ.stage !== STAGE.ended).length
      for (const civ of w.civs) {
        if (!born.has(civ.id)) {
          born.set(civ.id, [civ.parent, civ.slot, civ.ice])
        }
        if (civ.stage === STAGE.starfaring) {
          stars.add(civ.id)
        }
      }
    }
    advance(w, yearOfStep(200 * STEPS_PER_MIN))
    expect(steppedBack).toBe(0)
    const rows = rowsOf(epitaphsOf(w))
    expect(rows.map((row) => row[0])).toEqual(w.civs.filter((civ) => civ.stage === STAGE.ended).map((civ) => civ.id))
    for (const row of rows) {
      expect(originOf(row)).toEqual([...born.get(row[0])!, stars.has(row[0]) ? 1 : 0, w.civs[row[0]].joined])
    }
    expect(rows.filter((row) => row[6] >= 0).length).toBeGreaterThan(0)
    expect(rows.filter((row) => row[6] < 0 && row[9] === 1).length).toBeGreaterThan(0)
    expect(rows.filter((row) => row[9] === 0).length).toBeGreaterThan(0)
    expect(rows.filter((row) => row[8] === 1).length).toBeGreaterThan(0)
    const joined = rows.filter((row) => row[10] >= 0)
    expect(joined.length).toBeGreaterThan(0)
    expect(joined.every((row) => row[4] === END.other && w.civs[row[10]] !== undefined)).toBe(true)
    expect(rows.some((row) => row[10] < 0)).toBe(true)
  }, 120_000)

  test('every ended people is still in the model after a save and a resume, and wears the shield it wore alive', () => {
    const host = openSave(FIXTURE_COARSE, {})
    const [a, b, c] = foundTestCivs(host, 3)
    const w = worldOf(host)
    queueFound(w, { light: w.graph.open.findIndex((open, j) => open === 1 && w.graph.galaxy[j] >= 0 && ![a, b, c].some((home) => home.light === j)), slot: c.slot, run: 2, ice: true }, w.civYear)
    const known = w.civs.length
    host.region.step()
    const founded = w.civs.slice(known)
    expect(founded.length).toBe(4)
    const at = (light: number): Civ => founded.find((civ) => civ.home === light)!
    const [starfarer, inward, rising] = [at(a.light), at(b.light), at(c.light)]
    startStarfaring(w, starfarer, w.civYear)
    startInward(w, inward, w.civYear)
    queueBreakaway(w, starfarer, [at(a.light).home], w.civYear)
    host.region.step()
    const rebel = w.civs.find((civ) => civ.parent === starfarer.id)!
    const peoples = [starfarer, inward, rising, founded.find((civ) => civ.ice === 1)!, rebel]
    const alive = looksOf(pageOf(host), peoples, false)
    for (const civ of peoples) {
      expect(endCiv(w, civ, w.civYear, END.self, true)).toBe(true)
    }
    host.region.step()
    const table = civFrame(host.region).civEpitaphs
    for (const civ of peoples) {
      const row = rowsOf(table).find((r) => r[0] === civ.id)!
      expect(originOf(row)).toEqual([civ.parent, civ.slot, civ.ice, civ === starfarer || civ === rebel ? 1 : 0, -1])
    }
    const save = host.takeSave(0)
    const resumed = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    const again = worldOf(resumed)
    expect(civFrame(resumed.region).civEpitaphs).toEqual(table)
    expect(rowsOf(table).every((row) => again.civs[row[0]]?.id === row[0])).toBe(true)
    const gone = looksOf(pageOf(resumed), peoples, true)
    const kept = ({ home, charge, stars, brokeAway }: ShieldLook): unknown[] => [home, charge, stars, brokeAway]
    expect(gone.map(kept)).toEqual(alive.map(kept))
    expect(alive.map((look) => look.stars)).toEqual([true, false, false, false, true])
    expect(alive.map((look) => look.brokeAway)).toEqual([false, false, false, false, true])
    expect(alive[3].home).toBe('ice')
  }, 300_000)
})

/* A page opened on this universe now: one real frame, no world record and no shield kept from before. */
function pageOf(host: SimHost): CivShields {
  const frame = allocateFrame(nextPowerOfTwo(host.region.bodies.count))
  fillFrame(host.region, frame)
  const book = new CivBook()
  book.read(frame)
  return new CivShields({ seed: host.region.seed, book, hues: { hueOf: () => 2, patternOf: () => 1 } })
}

function looksOf(shields: CivShields, peoples: readonly Civ[], gone: boolean): ShieldLook[] {
  return peoples.map((civ) => shields.lookOf(civ.id, gone))
}
