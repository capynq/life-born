import { describe, expect, test } from 'bun:test'
import { setWorldsBudget, setWorldsForced, tapWorldRows, worldDigestOf, worldsStateOf, WORLD_REGION_NAMES } from '../src/features/worlds'
import { WORLD } from '../src/systems/world/config'
import { buildOf } from '../src/features/worlds/state'
import { STAGE } from '../src/systems/civ/config'
import { LAND_SLICES } from '../src/systems/world/globeLand'
import { COL, ROW_KIND } from '../src/systems/world/script'
import { Rng } from '../src/sim/rng'
import { SimHost } from '../src/worker/simHost'
import type { TestHome } from './helpers/civSim'
import { watch, worldOf } from './helpers/civSim'
import { homeWorldLost } from '../src/systems/civ/hooks'
import { homeSetUp, HOMES, pinsOf, plainTo, recordsOf } from './helpers/worldSim'

const TIMEOUT = 300_000
const STEPS = 900

function resumed(host: SimHost, snapshot = host.takeSave(0).snapshot): SimHost {
  return new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: structuredClone(snapshot), host: { jetLastAt: [] } } })
}

const runs = new Map<string, { steps: number; pins: ReturnType<typeof pinsOf> }>()

/* The plain run every schedule is held against, once per test file. */
function plain(): { steps: number; pins: ReturnType<typeof pinsOf> } {
  let run = runs.get('plain')
  if (run === undefined) {
    const { host } = homeSetUp()
    const steps = host.region.steps + STEPS
    plainTo(host, steps)
    run = { steps, pins: pinsOf(host) }
    runs.set('plain', run)
  }
  return run
}

function scheduled(set: (host: SimHost, homes: TestHome[]) => void): ReturnType<typeof pinsOf> {
  const { host, homes } = homeSetUp()
  set(host, homes)
  plainTo(host, plain().steps)
  return pinsOf(host)
}

describe('the worlds feature in the sim', () => {
  test('one way: the worlds attached or absent leave the bodies, life, civs and hand alone', () => {
    const off = homeSetUp({ disable: ['worlds'] }).host
    plainTo(off, plain().steps)
    const without = pinsOf(off)
    const { pins } = plain()
    expect(without.worlds).toBe('none')
    expect({ ...pins, worlds: '' }).toEqual({ ...without, worlds: '' })
  }, TIMEOUT)

  test('a home world per test civ, built up through the arc: countries, cities and their history', () => {
    const { host } = homeSetUp()
    plainTo(host, host.region.steps + STEPS)
    worldDigestOf(host.region)
    const records = recordsOf(host)
    expect(records.length).toBe(HOMES)
    for (const r of records) {
      expect(r.world.stage).toBeGreaterThanOrEqual(STAGE.starfaring)
      expect(r.world.countries.length).toBeGreaterThan(1)
      expect(r.world.cities.length).toBeGreaterThan(10)
      expect(r.world.log.length).toBeGreaterThan(10)
      expect(r.world.queue.length).toBe(0)
    }
  }, TIMEOUT)

  test('a star-age civ that loses its birth world lives on, and the world freezes into its ruins', () => {
    const { host } = homeSetUp()
    plainTo(host, host.region.steps + STEPS)
    const w = worldOf(host)
    const record = recordsOf(host).find((r) => w.civs[r.civ].stage >= STAGE.starfaring && w.civs[r.civ].stage !== STAGE.ended)!
    homeWorldLost(w, record.civ, w.civYear, null)
    expect(w.civs[record.civ].stage).not.toBe(STAGE.ended)
    expect(record.ended).toBe(w.civYear)
    host.region.step()
    worldDigestOf(host.region)
    expect(record.world.stage).toBe(STAGE.ended)
    expect(record.world.cities.length).toBeGreaterThan(0)
    expect(record.world.cities.every((c) => c.diedAt >= 0)).toBe(true)
    expect(record.world.pop.length).toBe(0)
    host.handle({ type: 'watchWorld', world: { sysId: record.key.sysId, slot: record.key.slot } })
    const frame = host.snapshot().frame
    expect(frame.worldDetailCiv).toBe(record.civ)
    expect(frame.worldRegions.length).toBe(WORLD.regions * WORLD_REGION_NAMES.length)
    expect(frame.worldCities.length).toBeGreaterThan(0)
  }, TIMEOUT)

  test('one digest for 1 tick a step, the default budget, unlimited, and forced current at every run', () => {
    const { pins } = plain()
    expect(scheduled((host) => setWorldsBudget(host.region, 1)).worlds).toBe(pins.worlds)
    expect(scheduled((host) => setWorldsBudget(host.region, Infinity)).worlds).toBe(pins.worlds)
    expect(scheduled((host) => setWorldsForced(host.region, true))).toEqual(pins)
  }, TIMEOUT)

  test('watched equals unwatched, the watch moving from world to world', () => {
    const { pins } = plain()
    const { host, homes } = homeSetUp()
    for (let k = 0; host.region.steps < plain().steps; k++) {
      if (k % 100 === 0) {
        const home = homes[(k / 100) % homes.length]
        host.handle({ type: 'watchWorld', world: k % 300 === 200 ? null : { sysId: home.sysId, slot: home.slot } })
      }
      host.region.step()
    }
    expect(pinsOf(host)).toEqual(pins)
  }, TIMEOUT)

  test('a digest or a save taken mid-run leaves a later digest alone', () => {
    const { pins, steps } = plain()
    const { host } = homeSetUp()
    plainTo(host, steps - STEPS / 2)
    worldDigestOf(host.region)
    host.takeSave(0)
    plainTo(host, steps)
    expect(pinsOf(host)).toEqual(pins)
  }, TIMEOUT)

  test('resume from a raw snapshot mid-land-build and from a lagging one mid-war equals the unbroken run', () => {
    const { pins, steps } = plain()
    const { host } = homeSetUp()
    setWorldsBudget(host.region, 1)
    plainTo(host, host.region.steps + 3)
    const state = worldsStateOf(host.region)
    const done = state.records.map((r) => buildOf(state, r.key)?.done ?? 0)
    expect(done.some((d) => d > 0 && d < LAND_SLICES)).toBe(true)
    expect(done.some((d) => d < LAND_SLICES)).toBe(true)
    const early = resumed(host, host.region.snapshot())
    let guard = 0
    while (!state.records.some((r) => r.world.wars.length > 0 && r.world.stage === STAGE.settled) && guard++ < STEPS) {
      host.region.step()
    }
    expect(guard).toBeLessThan(STEPS)
    expect(state.records.some((r) => r.world.queue.length > 0)).toBe(true)
    const mid = resumed(host, host.region.snapshot())
    for (const h of [early, mid, host]) {
      plainTo(h, steps)
      expect(pinsOf(h)).toEqual(pins)
    }
  }, TIMEOUT)

  test('a save inside the farming age, between two steps, resumes to the unbroken run', () => {
    const { pins, steps } = plain()
    const { host, homes } = homeSetUp()
    const rows: number[][] = []
    const home = homes[0]
    tapWorldRows(host.region, (record, row) => {
      if (record.key.sysId === home.sysId && record.key.slot === home.slot) {
        rows.push(row)
      }
    })
    let settled = -1
    let worldwide = -1
    while (worldwide < 0 && host.region.steps < steps) {
      host.region.step()
      for (const row of rows) {
        settled = settled < 0 && row[COL.kind] === ROW_KIND.stage && row[COL.stage] === STAGE.settled ? row[COL.year] : settled
        worldwide = worldwide < 0 && row[COL.kind] === ROW_KIND.stage && row[COL.stage] === STAGE.worldwide ? row[COL.year] : worldwide
      }
    }
    expect(settled).toBeGreaterThan(0)
    const again = homeSetUp().host
    while ((again.region.civ!.yearAt(again.region.steps + 1) as number) <= settled) {
      again.region.step()
    }
    again.handle({ type: 'watchWorld', world: { sysId: home.sysId, slot: home.slot } })
    let year = settled + 1
    again.civPacer.advanceTo(year, false)
    const record = recordsOf(again).find((r) => r.key.sysId === home.sysId && r.key.slot === home.slot)!
    while (record.world.wars.length === 0 && year < worldwide) {
      year += 25
      again.civPacer.advanceTo(year, false)
    }
    expect(record.world.wars.length).toBeGreaterThan(0)
    expect(record.world.stage).toBe(STAGE.settled)
    expect(record.world.year).toBeGreaterThan(settled)
    const save = again.takeSave(0)
    const back = resumed(again, save.snapshot)
    expect(back.region.civ!.year()).toBe(year)
    plainTo(back, steps)
    expect(pinsOf(back)).toEqual(pins)
    plainTo(again, steps)
    expect(pinsOf(again)).toEqual(pins)
  }, TIMEOUT)

  test('paced runs with ask holds and slow picks, on both host paths, equal the unpaced run', () => {
    const held = { beforeStep: 0, catchUp: 0 }
    for (const [chunkSeed, player, scale] of [
      [1, true, 1],
      [2, true, 0.02],
      [3, false, 0.05],
    ] as const) {
      const { host, homes } = homeSetUp({ maxStepsPerTick: 3 })
      watch(host, homes[0])
      watch(host, homes[2])
      host.speed = 4
      host.handle({ type: 'setPace', scale, player })
      host.handle({ type: 'watchWorld', world: { sysId: homes[1].sysId, slot: homes[1].slot } })
      const pacer = host.civPacer
      for (const path of ['beforeStep', 'catchUp'] as const) {
        const run = pacer[path].bind(pacer) as (a: never, b?: never) => boolean
        pacer[path] = ((a: never, b?: never) => {
          const reached = run(a, b)
          held[path] += reached ? 0 : 1
          return reached
        }) as never
      }
      const rng = new Rng(chunkSeed)
      const goal = host.region.steps + STEPS / 2
      let guard = 0
      while (host.region.steps < goal && guard++ < 200_000) {
        host.advance(rng.range(1, 3000), Infinity)
      }
      const flat = homeSetUp()
      watch(flat.host, flat.homes[0])
      watch(flat.host, flat.homes[2])
      plainTo(flat.host, host.region.steps)
      expect(pinsOf(host)).toEqual(pinsOf(flat.host))
    }
    expect(held.beforeStep).toBeGreaterThan(0)
    expect(held.catchUp).toBeGreaterThan(0)
  }, TIMEOUT)
})
