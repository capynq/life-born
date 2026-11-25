import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { deserialize } from 'node:v8'
import { anchoredState, civWorldOf, REFRESH_STEPS } from '../../src/features/civs'
import { presentPlanets } from '../../src/features/civs/refresh'
import { SYSTEM_COMPONENT, type SystemRecord } from '../../src/features/planetSystems'
import { isOlderUniverse } from '../../src/save/migrate'
import type { SaveRecord } from '../../src/save/format'
import { queueFound } from '../../src/systems/civ/hooks'
import type { CivWorld } from '../../src/systems/civ/types'
import { SimHost, type SimHostOptions } from '../../src/worker/simHost'

export const FIXTURE_600 = new URL('../fixtures/save-0d09c47.v8.gz', import.meta.url).pathname
export const FIXTURE_MINDS = new URL('../fixtures/save-d8c5077.minds.v8.gz', import.meta.url).pathname
/* Seed 3 at 5,850 game-s (scripts/make-save-fixture.ts --seed 3 --seconds 5850, tree 159508c): just before the civ light tier first coarsens. */
export const FIXTURE_COARSE = new URL('../fixtures/save-159508c.coarse.v8.gz', import.meta.url).pathname

export function loadRecord(path: string): SaveRecord {
  return deserialize(gunzipSync(readFileSync(path))) as SaveRecord
}

/* A universe from a committed save, opened the way the page opens it. */
export function openSave(path: string, options: Partial<SimHostOptions> = {}): SimHost {
  const record = loadRecord(path)
  return new SimHost({ seed: record.seed, threads: 0, ...options, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
}

export function worldOf(host: SimHost): CivWorld {
  anchoredState(host.region)
  const w = civWorldOf(host.region)
  if (w === null) {
    throw new Error('no civ world')
  }
  return w
}

export interface TestHome {
  light: number
  sysId: number
  slot: number
}

/* Test-only founding (minds take 2,000 game-s to arrive), once a refresh has given the lights their galaxy keys: `count` civs at RISING on open lights in a galaxy, every `every`-th by graph index, each on its host's first kept planet, at the loop's year. */
export function foundTestCivs(host: SimHost, count: number, every = 7): TestHome[] {
  const { region } = host
  const state = anchoredState(region)
  const w = worldOf(host)
  const inGalaxy = (): boolean => w.graph.galaxy.subarray(0, w.graph.n).some((key, j) => key >= 0 && w.graph.open[j] === 1)
  for (let guard = 0; !inGalaxy() && guard < 2 * REFRESH_STEPS; guard++) {
    region.step()
  }
  const records = region.component<SystemRecord>(SYSTEM_COMPONENT)
  const homes: TestHome[] = []
  let seen = 0
  for (let j = 0; j < w.graph.n && homes.length < count; j++) {
    if (w.graph.open[j] !== 1 || w.graph.galaxy[j] < 0) {
      continue
    }
    const record = records.get(state.host[j])
    const planet = record === undefined ? undefined : presentPlanets(region, record)[0]
    if (planet === undefined || seen++ % every !== 0) {
      continue
    }
    homes.push({ light: j, sysId: w.graph.sys[j], slot: planet.index })
  }
  for (const home of homes) {
    queueFound(w, { light: home.light, slot: home.slot, run: 1, ice: false }, w.civYear)
  }
  return homes
}

export function watch(host: SimHost, home: TestHome): void {
  host.region.enqueueAt({ type: 'civWatch', sysId: home.sysId, slot: home.slot, on: true }, host.region.civ!.year())
}

/* Runs every key the region's state allows (to the next step's year). */
export function settle(host: SimHost): void {
  host.region.civ!.runTo(Infinity)
}
