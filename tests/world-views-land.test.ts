import { describe, expect, test } from 'bun:test'
import { worldDigestOf, WORLD_ROW_NAMES } from '../src/features/worlds'
import { inputsOfKey } from '../src/features/worlds/script'
import { landOf, worldsStateOf } from '../src/features/worlds/state'
import { landKeyOfRow } from '../src/app/worldLands'
import { generateSurface } from '../src/surface/generate'
import { planetSeed } from '../src/surface/seed'
import { TERRAIN } from '../src/surface/terrain'
import { effectiveSpec } from '../src/systems/bombardment'
import { planetStateFor } from '../src/systems/classify'
import { ageHost, habitabilityLight, hostTimeOf } from '../src/systems/habitability'
import { hostClimate } from '../src/systems/handRows'
import { hostTraits } from '../src/systems/lost'
import { pairAt } from '../src/systems/pairDisplay'
import { starSystemSeed, systemOfStar } from '../src/systems/seed'
import { MODE, NONE } from '../src/systems/world/config'
import { landOfInputs } from '../src/systems/world/globeLand'
import { homeSetUp, HOMES, plainTo, recordsOf } from './helpers/worldSim'

const TIMEOUT = 300_000
const STEPS = 900

const isWater = (t: number): boolean => t === TERRAIN.deepWater || t === TERRAIN.shallowWater

describe('a home world has one land on the page and in the sim (LB-124 W4, design 3.3)', () => {
  test("the page's land from the shipped row is the sim's, and every owned cell and town site is ground the globe draws", () => {
    const { host } = homeSetUp()
    plainTo(host, host.region.steps + STEPS)
    worldDigestOf(host.region)
    const seed = host.region.seed
    const frame = host.snapshot().frame
    const width = WORLD_ROW_NAMES.length
    const rows: Record<(typeof WORLD_ROW_NAMES)[number], number>[] = []
    for (let o = 0; o + width <= frame.worldRows.length; o += width) {
      rows.push(Object.fromEntries(WORLD_ROW_NAMES.map((name, k) => [name, frame.worldRows[o + k]])) as Record<(typeof WORLD_ROW_NAMES)[number], number>)
    }
    const records = recordsOf(host)
    expect(records.length).toBe(HOMES)
    expect(rows.length).toBe(records.length)
    const state = worldsStateOf(host.region)
    let owned = 0
    let towns = 0
    for (const record of records) {
      const row = rows.find((r) => r.civ === record.civ)!
      const key = landKeyOfRow(seed, row)
      expect(key).toEqual(record.key)
      const page = landOfInputs(inputsOfKey(seed, key), key.under === 1)
      const sim = landOf(state, record) ?? landOfInputs(inputsOfKey(seed, record.key), record.key.under === 1)
      expect(Array.from(page.cellRegion)).toEqual(Array.from(sim.cellRegion))
      expect(Array.from(page.hab)).toEqual(Array.from(sim.hab))
      expect(Array.from(page.habitable)).toEqual(Array.from(sim.habitable))
      let at = -1
      for (let i = 0; i < frame.count; i++) {
        at = frame.id[i] === row.host ? i : at
      }
      expect(at).toBeGreaterThanOrEqual(0)
      const aged = ageHost(frame.mass[at], pairAt(seed, frame, at, row.host), hostTimeOf(frame, at))
      const spec = effectiveSpec(systemOfStar(seed, row.sysId), hostTraits(frame, at), hostClimate(frame, at))
      const planet = spec.planets.find((p) => p.index === row.slot)!
      const live = planetStateFor(planet, habitabilityLight(aged.mass, aged.pair))
      const drawn = generateSurface(planet, live.cls, planetSeed(starSystemSeed(seed, row.sysId), planet.index))
      expect(drawn.cols).toBe(page.cols)
      expect(drawn.rows).toBe(page.rows)
      const w = record.world
      const ground = (cell: number): boolean => (page.mode === MODE.under ? true : page.mode === MODE.shelf ? drawn.terrain[cell] !== TERRAIN.deepWater : !isWater(drawn.terrain[cell]))
      for (let cell = 0; cell < page.cellRegion.length; cell++) {
        const r = page.cellRegion[cell]
        if (page.hab[cell] === 1 && page.habitable[r] === 1 && w.owner[r] !== NONE) {
          owned++
          expect(ground(cell)).toBe(true)
        }
      }
      for (const city of w.cities) {
        if (city.diedAt < 0) {
          towns++
          expect(ground(page.site[city.region])).toBe(true)
        }
      }
    }
    expect(owned).toBeGreaterThan(500)
    expect(towns).toBeGreaterThan(20)
  }, TIMEOUT)
})
