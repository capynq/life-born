import { describe, expect, test } from 'bun:test'
import { deserialize, serialize } from 'node:v8'
import { GALAXY_RECORDS } from '../src/config'
import { galaxyRecordDigest, galaxyRecordState, galaxyRowsOf, type GalaxyRecordState } from '../src/features/galaxyRecords'
import type { AutoGravity } from '../src/sim/autoGravity'
import { bodyStateHash } from '../src/sim/stateHash'
import type { WorkerSave } from '../src/worker/protocol'
import { openSimHost, SimHost } from '../src/worker/simHost'

const SEED = 1
const BASE_STEP = 7_800
const CHECKS = [300, 600, 900] as const
const TIMEOUT = 300_000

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

  test('a save round-trips its records through v8 serialisation and the loader', () => {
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
})
