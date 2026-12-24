import { describe, expect, test } from 'bun:test'
import { drawCloser, prepareCloser, reframeCloser } from '../src/render/closer/draw'
import { CORE_FRAME } from '../src/render/closer/frame'
import { closerCityOf } from '../src/render/closer/fromWorld'
import { STATUS } from '../src/render/closer/layers'
import type { CloserCity } from '../src/render/closer/types'
import { LotWay } from '../src/render/way/lotWay'
import { wayClock } from '../src/render/way/wayClock'
import { STAGE } from '../src/systems/civ/config'
import { advance } from '../src/systems/civ/loop'
import { buildWorld, classById } from '../src/systems/world/classes'
import { createRun } from '../src/systems/world/run'
import { advanceWorld } from '../src/systems/world/tick'

/* LB-142: the lots of real towns of the model, record by record, as the city view is handed them. */
const RECORDS = 60
const YEARS = 20
const FPS = 30

function townHistory(worldSeed: number, runSeed: number, which: number): CloserCity[] {
  const built = buildWorld(classById('temperate'), worldSeed)
  const run = createRun(runSeed, built.land, built.kind.under)
  const look = { surface: built.surface, climate: built.climate, input: built.input, land: built.land, massEarth: built.planet.massEarth }
  const living = () => run.world.cities.filter((c) => c.diedAt < 0)
  let year = run.found
  const step = (years: number): void => {
    year += run.world.stage === STAGE.rising ? 2000 : years
    advance(run.civ, Math.floor(year))
    advanceWorld(run.world, run.land, Math.min(run.civ.civYear, year + 1), 1e6)
  }
  for (let guard = 0; guard < 200000 && !(living().length >= 4 && run.world.era >= 2); guard++) {
    step(10)
  }
  const { id } = living()[which]
  const out: CloserCity[] = []
  for (let i = 0; i < RECORDS && run.world.stage !== STAGE.ended; i++) {
    step(YEARS)
    const city = run.world.cities.find((c) => c.id === id)
    if (city !== undefined) {
      out.push(closerCityOf(look, run.world, city, run.world.year))
    }
  }
  return out
}

let year = 0
let wall = 0
const frame = (runs = true): void => {
  year += runs ? 1 : 0
  wall += 1 / FPS
  wayClock.step(year, wall, false)
}

describe('the lots of a real town', () => {
  const towns = ([[1003, 3], [1005, 1], [1007, 2]] as const).flatMap(([world, run]) => [0, 1].map((which) => townHistory(world, run, which)))

  test('a standing building never drops but for a newer age, and each record ends as it stands after a reload', () => {
    let redone = 0
    let rebuilt = 0
    for (const records of towns) {
      const scene = prepareCloser(records[0])
      const way = new LotWay()
      frame()
      drawCloser(scene, records[0], 0, way)
      for (const record of records.slice(1)) {
        reframeCloser(scene, record, CORE_FRAME)
        const was = { status: scene.layers.status.slice(), era: scene.layers.era.slice(), district: scene.layers.district.slice() }
        const known = prepareCloser(record)
        drawCloser(known, record, 0)
        const { layers } = scene
        const low = new Set<number>()
        for (let f = 0; f < 1.2 * FPS; f++) {
          frame()
          drawCloser(scene, record, 0, way)
          layers.status.forEach((status, k) => {
            if (was.status[k] === STATUS.built && status === STATUS.built && layers.rise[k] < 1) {
              low.add(k)
            }
          })
        }
        for (const k of low) {
          expect(known.layers.era[k]).toBeGreaterThan(was.era[k])
        }
        rebuilt += low.size
        known.layers.status.forEach((status, k) => {
          redone += status === STATUS.built && was.status[k] === STATUS.built && known.layers.era[k] === was.era[k] && known.layers.district[k] !== was.district[k] ? 1 : 0
        })
        const settled = drawCloser(known, record, 0)
        expect(drawCloser(scene, record, 0, way).every((v, i) => v === settled[i])).toBe(true)
      }
    }
    expect(redone).toBeGreaterThan(20)
    expect(rebuilt).toBeGreaterThan(0)
  }, 60_000)

  test('a record that lands under pause is shown at once', () => {
    const [records] = towns
    const from = records[0]
    const to = records[records.length - 1]
    const scene = prepareCloser(from)
    const way = new LotWay()
    for (let k = 0; k < FPS; k++) {
      frame(k < 5)
      drawCloser(scene, from, 0, way)
    }
    const before = drawCloser(scene, from, 0, way).slice()
    const fresh = prepareCloser(to)
    reframeCloser(scene, to, CORE_FRAME)
    const settled = drawCloser(fresh, to, 0)
    const after = drawCloser(scene, to, 0, way)
    expect(after.every((v, i) => v === settled[i])).toBe(true)
    expect(after.some((v, i) => v !== before[i])).toBe(true)
  })
})
