import { CIV } from '../src/systems/civ/config'
import { gateMisses, lines, misses, row, summarise, type Summary } from './civTune/census'
import { loadRecording } from './civTune/data'
import { writeEvents } from './civTune/events'
import { applyOverrides, SWEEP } from './civTune/overrides'
import { replay, type Census } from './civTune/replay'
import { buildTimeline, type Timeline } from './civTune/timeline'
import type { CivRecording } from './civTune/types'

/* LB-9 C2: the C1 civ model replayed on real light graphs. Each seed is recorded once headless (every open light, galaxy records and mergers, minds arrivals and falls, 25 to 90 game-min) into DIR, then replayed over SALTS civ seeds; prints the census per seed and pooled against the design's C2 targets and exits 1 on a miss. ARMS=<name>:<spec>;... compares whole censuses instead (see compareArms). SWEEP=1 adds the sensitivity table (SWEEP_SALTS salts per arm; the graph is rebuilt per arm, so richness knobs move); EVENTS=<dir> writes the salt-0 event file per seed for the C2m map mock. Env: SEEDS=1,2,3 SALTS=100 DIR=<data dir> REF=3600 (the mark the graph is placed at) THREADS=6 SET=<CIV overrides, see civTune/overrides.ts>. */
const env = process.env
const seeds = (env.SEEDS ?? '1,2,3').split(',').map(Number)
const salts = Number(env.SALTS ?? 100)
const sweepSalts = Number(env.SWEEP_SALTS ?? 20)
const dir = env.DIR ?? `${env.TMPDIR ?? '/tmp'}/civTune`
const ref = Number(env.REF ?? 3600)
const plan = { dir, start: 1500, end: 5400, every: 10, refs: [2700, 3600, 4500], threads: Number(env.THREADS ?? 6) }
const log = (line: string): void => console.log(line)

function census(timelines: readonly Timeline[], count: number): { perSeed: Census[][]; pooled: Summary } {
  const perSeed = timelines.map((tl) => Array.from({ length: count }, (_, salt) => replay(tl, salt).census))
  return { perSeed, pooled: summarise('pooled', perSeed.flat()) }
}

function describe(tl: Timeline): void {
  const g = tl.graph
  let nearest = 0
  const gaps: number[] = []
  for (let i = 0; i < g.n; i++) {
    if (g.nStart[i + 1] > g.nStart[i]) {
      gaps.push(g.nDist[g.nStart[i]])
    } else {
      nearest++
    }
  }
  gaps.sort((a, b) => a - b)
  const open = (t: number): number => [...(tl.open.get(t)?.values() ?? [])].reduce((a, v) => a + v[0], 0)
  const big = (t: number): number => [...(tl.open.get(t)?.values() ?? [])].filter((v) => v[1] === 1).length
  const rich = [...g.rich].sort((a, b) => a - b)
  log(`seed ${tl.seed}: ${g.n} lights in the graph (ref ${tl.ref} s); open in records at 30/45/60/90 min ${open(1800)}/${open(2700)}/${open(3600)}/${open(5400)}; big galaxies at 60/90 ${big(3600)}/${big(5400)}; median nearest spacing ${gaps[gaps.length >> 1]?.toFixed(1)} units (${nearest} with no neighbour in reach); richness p10/p50/p90 ${rich[Math.floor(rich.length * 0.1)].toFixed(2)}/${rich[rich.length >> 1].toFixed(2)}/${rich[Math.floor(rich.length * 0.9)].toFixed(2)}; minds ${tl.happenings.filter((h) => h.kind === 'minds').length} (unresolved ${tl.unresolvedMinds}), key drift ${tl.keyDrift}`)
}

/* ARMS=<name>:<SET spec>;... runs the full census per arm (graph rebuilt) and picks the first arm, in the order given (names starting with info are reported only), that passes the pooled targets and the per-seed gate. */
function compareArms(recordings: readonly CivRecording[], arms: string): void {
  let pick = ''
  for (const arm of arms.split(';')) {
    const [name, spec] = arm.split(':')
    const undo = applyOverrides(spec)
    const { perSeed, pooled } = census(
      recordings.map((rec) => buildTimeline(rec, ref)),
      salts,
    )
    undo()
    const seedRows = perSeed.map((runs, i) => summarise(`seed ${seeds[i]}`, runs))
    log(`arm ${name} (${spec}), ${salts} salts`)
    seedRows.forEach((s) => log(`  ${s.label}: ${row(s)}`))
    log(`  pooled: ${row(pooled)}`)
    const missed = [...misses(pooled), ...gateMisses(seedRows)]
    log(missed.length === 0 ? '  PASS' : `  MISS: ${missed.join('; ')}`)
    if (missed.length === 0 && pick === '' && !name.startsWith('info')) {
      pick = name
    }
  }
  log(pick === '' ? 'NO ARM PASSES' : `PICK ${pick}`)
  if (pick === '') {
    process.exitCode = 1
  }
}

function main(): void {
  if (env.SET !== undefined && env.SET !== '') {
    applyOverrides(env.SET)
    log(`SET ${env.SET}`)
  }
  const recordings = seeds.map((seed) => loadRecording(seed, plan, log))
  const timelines = recordings.map((rec) => buildTimeline(rec, ref))
  timelines.forEach(describe)
  if (env.ARMS !== undefined && env.ARMS !== '') {
    compareArms(recordings, env.ARMS)
    return
  }
  const t0 = Date.now()
  const { perSeed, pooled } = census(timelines, salts)
  log(`census: ${salts} salts x ${seeds.length} seeds, wall ${((Date.now() - t0) / 1000).toFixed(0)}s`)
  perSeed.forEach((runs, i) => lines(summarise(`seed ${seeds[i]}`, runs)).forEach(log))
  lines(pooled).forEach(log)
  if (env.SWEEP === '1') {
    log(`sensitivity (${sweepSalts} salts x ${seeds.length} seeds; pooled medians)`)
    log(`  base: ${row(census(timelines, sweepSalts).pooled)}`)
    for (const knob of SWEEP) {
      for (const spec of knob.specs) {
        const undo = applyOverrides(spec)
        const rebuilt = recordings.map((rec) => buildTimeline(rec, ref))
        log(`  ${knob.id} ${spec}: ${row(census(rebuilt, sweepSalts).pooled)}`)
        undo()
      }
    }
  }
  if (env.EVENTS !== undefined && env.EVENTS !== '') {
    for (const tl of timelines) {
      const out = writeEvents(tl, 0, env.EVENTS, { set: env.SET ?? '', civ: CIV })
      log(`events seed ${tl.seed}: ${out.rows} rows -> ${out.path}; owner and probe-mark rows replay to the final tables: ${out.ownerCheck}`)
      if (!out.ownerCheck) {
        process.exitCode = 1
      }
    }
  }
  const missed = [...misses(pooled), ...gateMisses(perSeed.map((runs, i) => summarise(`seed ${seeds[i]}`, runs)))]
  log(missed.length === 0 ? 'TARGETS PASS' : `TARGETS MISS:\n  ${missed.join('\n  ')}`)
  if (missed.length > 0) {
    process.exitCode = 1
  }
}

main()
