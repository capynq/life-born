import { GALAXY_RECORDS } from '../src/config'
import { galaxyRecordDigest, galaxyRecordState, type GalaxyRecord } from '../src/features/galaxyRecords'
import { SimHost } from '../src/worker/simHost'

/* Headless readout of the sim galaxy records (LB-62). SEEDS=1,2 DURATION=2400 EVERY=600 THREADS=0 bun scripts/galaxyRecords.ts */
const env = process.env
const seeds = (env.SEEDS ?? '1').split(',').map((s) => Number(s.trim()))
const duration = Number(env.DURATION ?? 2400)
const every = Number(env.EVERY ?? 600)
const threads = Number(env.THREADS ?? 0)

function seconds(t: number): string {
  return t < 0 ? '-' : `${Math.round(t)}s`
}

function rowOf(rec: GalaxyRecord): string {
  const merged = rec.mergedFrom.map((m) => `${m.key}@${seconds(m.time)}`).join(',')
  return `  key ${rec.key} stars ${rec.stars} remnants ${rec.remnants} holes ${rec.holes} peak ${rec.peakStars} established ${seconds(rec.establishedAt)} big ${seconds(rec.bigAt)}${merged === '' ? '' : ` merged ${merged}`}`
}

for (const seed of seeds) {
  const host = new SimHost({ seed, threads })
  host.handle({ type: 'command', command: { type: 'bang' } })
  const { region } = host
  for (let mark = every; mark <= duration; mark += every) {
    while (region.epochTime() + 1e-6 < mark) {
      region.step()
    }
    const state = galaxyRecordState(region)
    const established = state.records.filter((rec) => rec.establishedAt >= 0)
    const big = established.filter((rec) => rec.stars >= GALAXY_RECORDS.bigStars)
    console.log(`seed ${seed} t=${mark}s steps ${region.steps} records ${state.records.length} established ${established.length} big ${big.length} digest ${galaxyRecordDigest(state)}`)
    for (const rec of established) {
      console.log(rowOf(rec))
    }
  }
  const solver = region.solver as { dispose?: () => void }
  solver.dispose?.()
}
