import { describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { deserialize, serialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { GALAXY_RECORDS } from '../src/config'
import { galaxyRecordDigest, galaxyRecordState, galaxyRowsOf, type GalaxyRecordState } from '../src/features/galaxyRecords'
import { haloRecords, type HaloState } from '../src/features/halos/model'
import type { SaveRecord } from '../src/save/format'
import { isOlderUniverse } from '../src/save/migrate'
import type { AutoGravity } from '../src/sim/autoGravity'
import { bodyStateHash } from '../src/sim/stateHash'
import type { WorkerSave } from '../src/worker/protocol'
import { openSimHost, SimHost } from '../src/worker/simHost'

const SEED = 1
const BASE_STEP = 7_800
const CHECKS = [300, 600, 900] as const
const PASS_STEPS = 90
const TIMEOUT = 300_000
const fixture = (name: string): SaveRecord => deserialize(gunzipSync(readFileSync(new URL(`./fixtures/${name}`, import.meta.url).pathname))) as SaveRecord

let cachedBase: WorkerSave | undefined

function baseSave(): WorkerSave {
  if (cachedBase === undefined) {
    const host = new SimHost({ seed: SEED, threads: 0 })
    host.handle({ type: 'command', command: { type: 'bang' } })
    runTo(host, BASE_STEP)
    cachedBase = structuredClone(host.takeSave(0))
  }
  return structuredClone(cachedBase)
}

function runTo(host: SimHost, steps: number): void {
  while (host.region.steps < steps) {
    host.region.step()
  }
}

function resumed(threads: number, clock?: () => number, budgetMs?: number): SimHost {
  const save = baseSave()
  return new SimHost({ seed: SEED, threads, clock, budgetMs, resume: { snapshot: save.snapshot, host: save.host } })
}

function stateOf(host: SimHost): string {
  return `${galaxyRecordDigest(galaxyRecordState(host.region))}:${bodyStateHash(host.region.bodies)}`
}

function dispose(host: SimHost): void {
  const solver = host.region.solver as { dispose?: () => void }
  solver.dispose?.()
}

async function untilReady(solver: AutoGravity): Promise<void> {
  const limit = performance.now() + 20_000
  while (!solver.poolReady) {
    if (performance.now() > limit) {
      throw new Error('gravity helpers did not start')
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

function disjointMembers(state: GalaxyRecordState): boolean {
  const seen = new Set<number>()
  for (const rec of state.records) {
    for (const id of rec.members) {
      if (seen.has(id)) {
        return false
      }
      seen.add(id)
    }
  }
  return true
}

describe('galaxy records are the same at any thread count and speed', () => {
  test('0, 2 and 6 gravity helpers give the same records and bodies, and the pool ran', async () => {
    const runs: string[][] = []
    for (const threads of [0, 2, 6]) {
      const host = resumed(threads)
      const solver = host.region.solver as AutoGravity
      if (threads > 0) {
        await untilReady(solver)
      }
      const at: string[] = []
      for (const check of CHECKS) {
        runTo(host, BASE_STEP + check)
        at.push(stateOf(host))
      }
      if (threads > 0) {
        expect(solver.pooledEvaluations).toBeGreaterThan(0)
      }
      dispose(host)
      runs.push(at)
    }
    expect(galaxyRecordState(resumed(0).region).records.length).toBeGreaterThan(0)
    expect(runs[1]).toEqual(runs[0])
    expect(runs[2]).toEqual(runs[0])
  }, TIMEOUT)

  test('speed 1 and speed 64 give the same records at the same step', () => {
    const wanted = new Set(CHECKS.map((c) => BASE_STEP + c))
    const last = BASE_STEP + CHECKS[CHECKS.length - 1]
    const runAt = (speed: number): Map<number, string> => {
      let fake = 0
      const host = resumed(0, () => (fake += 1), 13)
      host.speed = speed
      const found = new Map<number, string>()
      const stepOnce = host.region.step.bind(host.region)
      host.region.step = (): void => {
        stepOnce()
        if (wanted.has(host.region.steps)) {
          found.set(host.region.steps, stateOf(host))
        }
      }
      let guard = 0
      while (host.region.steps < last && guard++ < 1e6) {
        host.advance(1000 / 60)
        host.snapshot()
      }
      return found
    }
    const slow = runAt(1)
    const fast = runAt(64)
    expect(slow.size).toBe(CHECKS.length)
    expect([...fast]).toEqual([...slow])
  }, TIMEOUT)
})

describe('galaxy records in saves', () => {
  test('a save in the middle of a run resumes the records exactly', () => {
    const live = resumed(0)
    runTo(live, BASE_STEP + CHECKS[0])
    const save = structuredClone(live.takeSave(0))
    runTo(live, BASE_STEP + CHECKS[2])
    const again = new SimHost({ seed: SEED, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    runTo(again, BASE_STEP + CHECKS[2])
    expect(stateOf(again)).toBe(stateOf(live))
  }, TIMEOUT)

  test('a save round-trips its records through v8 serialisation and the strict loader', () => {
    const save = baseSave()
    const saved = save.snapshot.featureState.galaxyRecords as GalaxyRecordState
    expect(saved.records.some((rec) => rec.establishedAt >= 0 && rec.stars >= GALAXY_RECORDS.minStars)).toBe(true)
    const copy = deserialize(serialize(save)) as WorkerSave
    const opened = openSimHost({ seed: SEED, threads: 0, resume: { snapshot: copy.snapshot, host: copy.host } })
    expect(opened.ok).toBe(true)
    if (!opened.ok) {
      return
    }
    expect(galaxyRecordState(opened.host.region)).toEqual(saved)
    const rows = galaxyRowsOf(opened.host.snapshot(0).frame.galaxies)
    expect(rows).toEqual(
      saved.records.map((rec) => ({
        key: rec.key,
        stars: rec.stars,
        remnants: rec.remnants,
        holes: rec.holes,
        stellarMass: Math.fround(rec.stellarMass),
        peakStars: rec.peakStars,
        establishedAt: Math.fround(rec.establishedAt),
        bigAt: Math.fround(rec.bigAt),
      })),
    )
  }, TIMEOUT)

  test('a save without records backfills the same keys, stars and members as the straight run', () => {
    const save = baseSave()
    delete save.snapshot.featureState.galaxyRecords
    const backfilled = new SimHost({ seed: SEED, threads: 0, resume: { snapshot: save.snapshot, host: save.host, tolerant: true } })
    expect(backfilled.migrated?.missingFeatureState).toContain('galaxyRecords')
    const straight = resumed(0)
    runTo(backfilled, BASE_STEP + PASS_STEPS)
    runTo(straight, BASE_STEP + PASS_STEPS)
    const facts = (host: SimHost): unknown => galaxyRecordState(host.region).records.map((rec) => [rec.key, rec.stars, rec.remnants, rec.holes, rec.members])
    expect(facts(backfilled)).toEqual(facts(straight))
    const now = backfilled.region.epochTime()
    const halos = haloRecords(backfilled.region)
    galaxyRecordState(backfilled.region).records.forEach((rec, k) => {
      const held = now - halos[k].bornAt >= GALAXY_RECORDS.holdSeconds
      expect(rec.establishedAt >= 0).toBe(rec.stars >= GALAXY_RECORDS.minStars && held)
    })
    expect(galaxyRecordState(backfilled.region).records.some((rec) => rec.establishedAt >= 0)).toBe(true)
  }, TIMEOUT)
})

describe('old fixture saves load and backfill their galaxy records', () => {
  test('save-0d09c47 gets one record per halo on its first pass, keyed by the halo uid', () => {
    const record = fixture('save-0d09c47.v8.gz')
    const savedHalos = (record.snapshot.featureState.halos as HaloState).records.map((rec) => rec.uid)
    expect(savedHalos.length).toBeGreaterThan(0)
    const opened = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
    expect(opened.ok).toBe(true)
    if (!opened.ok) {
      return
    }
    const { host } = opened
    expect(host.migrated?.missingFeatureState).toContain('galaxyRecords')
    runTo(host, host.region.steps + PASS_STEPS)
    const state = galaxyRecordState(host.region)
    expect(state.records.map((rec) => rec.key)).toEqual(haloRecords(host.region).map((rec) => rec.uid))
    expect(state.records.some((rec) => rec.stars >= GALAXY_RECORDS.minStars && rec.establishedAt >= 0)).toBe(true)
    expect(disjointMembers(state)).toBe(true)
    for (const [lost, kept] of Object.entries(state.successor)) {
      expect(state.records.some((rec) => rec.key === kept) || kept === -1 || Object.hasOwn(state.successor, kept)).toBe(true)
      expect(Number(lost)).not.toBe(kept)
    }
  }, TIMEOUT)

  test('save-f4c5694, made before any halo, loads with an empty record list and steps', () => {
    const record = fixture('save-f4c5694.v8.gz')
    expect((record.snapshot.featureState.halos as HaloState).records.length).toBe(0)
    const opened = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
    expect(opened.ok).toBe(true)
    if (!opened.ok) {
      return
    }
    expect(opened.host.migrated?.missingFeatureState).toContain('galaxyRecords')
    runTo(opened.host, opened.host.region.steps + PASS_STEPS)
    expect(galaxyRecordState(opened.host.region).records.length).toBe(haloRecords(opened.host.region).length)
  }, TIMEOUT)
})
