import { appendFileSync, readFileSync } from 'node:fs'
import { Kind } from '../src/sim/bodies'
import { halos } from '../src/sim/fof'
import { createGameRegion } from '../src/worker/simHost'
import { SEEDS, PRE_SECONDS, OUT, MERGE, HALO_LINKING, HALO_MIN_MEMBERS, ACTIVE } from './disc-probe/config'
import { type VariantRun } from './disc-probe/types'
import { advance, candidateOf } from './disc-probe/field'
import { runVariant, fidelityCheck } from './disc-probe/simulate'
import { fmt, printRun, summarize } from './disc-probe/report'

function runSeed(seed: number): VariantRun[] {
  const started = performance.now()
  const region = createGameRegion(seed)
  region.enqueue({ type: 'bang' })
  advance(region, PRE_SECONDS)
  const snapshot = region.snapshot()
  console.log(fidelityCheck(region, seed, snapshot))
  const scan = createGameRegion(seed)
  scan.restore(snapshot)
  const candidates = halos(scan.bodies, Kind.DarkMatter, HALO_LINKING, HALO_MIN_MEMBERS).map((h) => candidateOf(scan.bodies, h))
  console.log(
    `seed ${seed} at t=${PRE_SECONDS}s: halos ${candidates.length} members [${candidates.map((c) => c.halo.members.length).join(' ')}] BH-in-r90 [${candidates.map((c) => (c.hole === null ? 'none' : fmt(c.hole, 1))).join(' ')}]`,
  )
  const runs = ACTIVE.map((spec) => {
    const run = runVariant(seed, snapshot, spec, candidates[0])
    printRun(run)
    if (OUT !== undefined) {
      appendFileSync(OUT, `probe-json ${JSON.stringify(run)}\n`)
    }
    return run
  })
  console.log(`seed ${seed} wall ${((performance.now() - started) / 1000).toFixed(1)} s`)
  return runs
}

if (MERGE !== undefined) {
  const runs: VariantRun[] = []
  for (const file of MERGE.split(',')) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (line.startsWith('probe-json ')) {
        runs.push(JSON.parse(line.slice('probe-json '.length)) as VariantRun)
      }
    }
  }
  summarize(runs)
} else {
  const all: VariantRun[] = []
  for (const seed of SEEDS) {
    all.push(...runSeed(seed))
  }
  summarize(all)
}
