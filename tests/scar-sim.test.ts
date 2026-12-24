import { expect, test } from 'bun:test'
import { ScarBook, type ScarSource } from '../src/app/scarBook'
import { yearOfStep } from '../src/engine/civClock'
import { CIV_ROW_COLUMNS, rowsOf } from '../src/features/civs/frame'
import { STAGE } from '../src/systems/civ/config'
import { flipLight } from '../src/systems/civ/hooks'
import { advance } from '../src/systems/civ/loop'
import type { CivWorld } from '../src/systems/civ/types'
import { createWorld } from '../src/systems/civ/world'
import { foundingPlan, galaxyGraph, queuePlan, STEPS_PER_MIN } from './helpers/civGraph'

/* Stars taken by force, as the page reads the sim's own tables many steps apart (LB-143, step 7). */

const READ_STEPS = 40
const LOST = 26

/* The lost count comes from the frame's rows, as the page gets it. */
function tablesOf(w: CivWorld, host: number[], worldYear: number): ScarSource {
  const rows = rowsOf({ host } as never, w)
  const civs = new Map(w.live.map((id, k) => [id, { id, parent: w.civs[id].parent, homeSys: w.graph.sys[w.civs[id].home], lostConflict: rows[k * CIV_ROW_COLUMNS + LOST] }]))
  const t = w.lights
  const held = Array.from({ length: t.count }, (_, s) => s).filter((s) => civs.has(t.civ[s]))
  return { civs, epitaphs: new Map(), count: held.length, sys: held.map((s) => w.graph.sys[t.light[s]]), civ: held.map((s) => t.civ[s]), colony: held.map(() => 1), isMark: () => false, worldYear } as unknown as ScarSource
}

test('stars that change hands in peace between two far reads show no fight, one taken by force does', () => {
  const graph = galaxyGraph(3, 500, 90)
  const host = Array.from({ length: graph.n }, (_, i) => i)
  const w = createWorld(1, graph, 33 * STEPS_PER_MIN - 5)
  queuePlan(w, foundingPlan(1, graph, 90, 33, 90), yearOfStep)
  const lost = (): number => w.civs.reduce((n, c) => n + c.lostConflict, 0)
  const book = new ScarBook()
  let peaceful = 0
  let holders = new Map<number, number>()
  let step = 33 * STEPS_PER_MIN
  for (; step <= 110 * STEPS_PER_MIN; step += READ_STEPS) {
    const before = lost()
    advance(w, yearOfStep(step))
    const now = tablesOf(w, host, yearOfStep(step))
    book.read(now, [])
    for (let r = 0; r < now.count; r++) {
      const was = holders.get(now.sys[r])
      peaceful += was !== undefined && was !== now.civ[r] && now.civs.has(was) ? 1 : 0
    }
    holders = new Map(Array.from({ length: now.count }, (_, r) => [now.sys[r], now.civ[r]]))
    expect([...book.taken.values()].filter((t) => t.year === now.worldYear).length).toBeLessThanOrEqual(lost() - before)
  }
  expect(peaceful).toBeGreaterThan(0)
  const { taken } = book
  const had = taken.size
  const people = w.live.map((id) => w.civs[id]).filter((c) => c.stage === STAGE.starfaring && c.lights > 2)
  const [loser, taker] = people.filter((c) => people.every((q) => q.parent !== c.id && c.parent !== q.id))
  const light = [...w.lights.light.slice(0, w.lights.count)].find((l) => w.lights.owner[l] === loser.id && l !== loser.home && l !== taker.home) as number
  flipLight(w, light, taker.id, yearOfStep(step - READ_STEPS))
  book.read(tablesOf(w, host, yearOfStep(step - READ_STEPS)), [])
  expect(taken.size).toBe(had + 1)
  expect(taken.get(graph.sys[light])?.civ).toBe(taker.id)
}, 30_000)
