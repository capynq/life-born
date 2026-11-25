import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { LIFE } from '../src/config'
import { replayUniverse, slotsOf, type HitMode } from './lifeTune/replay'
import { recordUniverse } from './lifeTune/record'
import { HORIZONS, addTally, contextOf, emptyTally, firstMinds, quantile, tallyOf, type Tally, type Universe } from './lifeTune/stats'
import type { Recorded, SlotOutcome } from './lifeTune/types'

/* Life tuning replay (LB-7 calibrator). Records each seed once (headless sim, 6 helper threads) to DURATION epoch s, then replays every ever-habitable slot through the real systems/life.ts over many salts and checks the criteria; exit code 1 on a miss. HITS=real replays the sim's recorded planetImpact events (only the life draws change per salt); HITS=salted redraws each system's base-stream hits per salt with the real impactsInBin (recorded shower bins are not redrawn, so showers drop out); HITS=real,salted runs both and judges the first one. Minds per universe is a warning, not a failure. Env: SEEDS=1,2,3 DURATION=5400 EVERY=2 THREADS=6 DIR=<data dir> SALTS=24 SALTED_SALTS=6 HITS=real,salted; overrides P2 P4 P5 P6 M I FLOOR JITTER SCALE; ALLPASS=1 sets every pass and M to 1 (the all-pass sanity). */
const env = process.env
const num = (name: string, fallback: number): number => {
  const value = Number(env[name] ?? fallback)
  if (!Number.isFinite(value)) {
    throw new Error(`parameter ${name} is not a number`)
  }
  return value
}
const seeds = (env.SEEDS ?? '1,2,3').split(',').map(Number)
const duration = num('DURATION', 5400)
const dir = env.DIR ?? `${env.TMPDIR ?? '/tmp'}/lifeTune`
const salts = num('SALTS', 24)
const saltedSalts = num('SALTED_SALTS', 6)
const modes = (env.HITS ?? 'real,salted').split(',') as HitMode[]

const CRITERIA = { rateMin: 0.1, rateMax: 0.15, iceMin: 0.2, iceMax: 0.28, medianMin: 30, medianMax: 40, under30Max: 0.25, over45Max: 0.1, mindsLow: 8, mindsHigh: 11 }
const MUTABLE = LIFE as unknown as { mindsPass: number; iceMindsFactor: number; surface: { rung: number; pass: number }[]; ice: { rung: number; pass: number }[]; mindsFloor: number; mindsFloorJitter: number; timeScale: number }

function applyOverrides(): void {
  const allPass = env.ALLPASS === '1'
  const passAt = (rung: number, name: string, fallback: number): void => {
    MUTABLE.surface.find((r) => r.rung === rung)!.pass = allPass ? 1 : num(name, fallback)
  }
  passAt(2, 'P2', MUTABLE.surface[1].pass)
  passAt(4, 'P4', MUTABLE.surface[3].pass)
  passAt(5, 'P5', MUTABLE.surface[4].pass)
  passAt(6, 'P6', MUTABLE.surface[5].pass)
  const m = allPass ? 1 : num('M', MUTABLE.mindsPass)
  const iceFactor = num('I', MUTABLE.iceMindsFactor)
  MUTABLE.mindsPass = m
  MUTABLE.iceMindsFactor = iceFactor
  MUTABLE.surface[6].pass = m
  MUTABLE.ice[3].pass = m * iceFactor
  MUTABLE.mindsFloor = num('FLOOR', MUTABLE.mindsFloor)
  MUTABLE.mindsFloorJitter = num('JITTER', MUTABLE.mindsFloorJitter)
  MUTABLE.timeScale = num('SCALE', MUTABLE.timeScale)
}

function load(seed: number): Universe {
  const path = `${dir}/life-seed${seed}.json`
  if (!existsSync(path)) {
    mkdirSync(dir, { recursive: true })
    const data = recordUniverse(seed, duration, num('EVERY', 2), num('THREADS', 6), (line) => console.log(line))
    writeFileSync(path, JSON.stringify(data))
  }
  const data = JSON.parse(readFileSync(path, 'utf8')) as Recorded
  return { data, slots: slotsOf(data) }
}

const f = (x: number, d = 2): string => (Number.isFinite(x) ? x.toFixed(d) : 'never')
const pct = (x: number): string => `${(100 * x).toFixed(0)}%`

interface Run {
  outcomes: SlotOutcome[][][]
}

function runMode(universes: readonly Universe[], mode: HitMode): Run {
  const count = mode === 'real' ? salts : saltedSalts
  const t0 = Date.now()
  const outcomes = universes.map((universe) => Array.from({ length: count }, (_, salt) => replayUniverse(universe.data, universe.slots, mode, salt)))
  console.log(`replay ${mode}: ${count} salts x ${universes.length} seeds, wall ${((Date.now() - t0) / 1000).toFixed(0)}s`)
  return { outcomes }
}

function horizonLines(universes: readonly Universe[], run: Run): Tally {
  let at60 = emptyTally()
  for (const h of HORIZONS) {
    const pooled = emptyTally()
    const rows = universes.map((universe, i) => {
      const ctx = contextOf(universe, h)
      const tally = emptyTally()
      for (const outcomes of run.outcomes[i]) {
        addTally(tally, tallyOf(outcomes, ctx))
      }
      addTally(pooled, tally)
      return `${f(tally.minds / tally.universes, 1)}`
    })
    const u = pooled.universes
    console.log(`H${h / 60}: rate ${f(pooled.mS / pooled.nS, 3)} (3-Gyr worlds ${f(pooled.nS / u, 0)}/universe) minds/universe ${rows.join('/')} (mean ${f(pooled.minds / u, 1)}) ice ${pct(pooled.ice / pooled.minds)} big ${f(pooled.big / u, 1)}/universe with minds ${pct(pooled.bigWith / pooled.big)} minds per big ${f(pooled.mindsInBig / pooled.big, 2)}`)
    if (h === 3600) {
      at60 = pooled
    }
  }
  return at60
}

function deadEnds(universes: readonly Universe[], run: Run): void {
  let ladders = 0
  let minds = 0
  let closed = 0
  let open = 0
  const rungs: Record<number, number> = {}
  universes.forEach((_, i) => {
    for (const outcomes of run.outcomes[i]) {
      for (const out of outcomes) {
        if (!out.everSurfaceLife || out.lastMode !== 1) {
          continue
        }
        ladders++
        minds += out.minds.length > 0 ? 1 : 0
        if (out.stalledRung > 0) {
          rungs[out.stalledRung] = (rungs[out.stalledRung] ?? 0) + 1
          closed += out.closedStalled ? 1 : 0
          open += out.closedStalled ? 0 : 1
        }
      }
    }
  })
  const hardest = Object.entries(rungs).sort((a, b) => b[1] - a[1])[0]
  console.log(`surface ladders with life (data end): ${ladders / run.outcomes[0].length / universes.length | 0}/universe; minds ${pct(minds / ladders)}; stalled now: world closed ${pct(closed / ladders)}, still open ${pct(open / ladders)}; stalled at rung ${JSON.stringify(rungs)}; hardest rung ${hardest === undefined ? '-' : hardest[0]}`)
}

function main(): void {
  const failures: string[] = []
  const warnings: string[] = []
  applyOverrides()
  console.log(`CRITERIA ${JSON.stringify(CRITERIA)}`)
  console.log(`LIFE surface ${LIFE.surface.map((r) => `${r.build}/${r.mean}/${r.pass}`).join(' ')} ice ${LIFE.ice.map((r) => `${r.build}/${r.mean}/${r.pass}`).join(' ')} mindsPass ${LIFE.mindsPass} ice factor ${LIFE.iceMindsFactor} floor ${LIFE.mindsFloor} jitter ${LIFE.mindsFloorJitter} scale ${LIFE.timeScale}`)
  const universes = seeds.map(load)
  for (const u of universes) {
    const hits = u.data.hits.length
    const matches = hits === u.data.ledgerImpacts
    console.log(`seed ${u.data.seed}: ${u.slots.length} ever-habitable slots, ${hits} recorded planetImpact events (${u.data.hits.filter((h) => h.shower).length} shower) vs the sim ledger ${u.data.ledgerImpacts} (${u.data.ledgerShowers} shower)${matches ? '' : ' MISMATCH: the listener misses hits'}, offset ${u.data.offset}`)
    if (!matches) {
      failures.push(`seed ${u.data.seed}: recorded ${hits} impact events, ledger ${u.data.ledgerImpacts}`)
    }
  }
  for (const mode of modes) {
    const judged = mode === modes[0]
    console.log(`=== hits ${mode}${mode === 'salted' ? ' (base stream redrawn per salt, showers not redrawn; informational unless first)' : ' (the sim\'s own recorded hits; only the life draws change per salt)'} ===`)
    const run = runMode(universes, mode)
    const at60 = horizonLines(universes, run)
    const firsts = universes.map((u, i) => run.outcomes[i].map((outcomes) => firstMinds(outcomes, u.data.offset)))
    let u30 = 0
    let o45 = 0
    let n = 0
    firsts.forEach((xs, i) => {
      const med = quantile(xs, 0.5)
      const lo = xs.filter((x) => x < 30).length / xs.length
      const hi = xs.filter((x) => x > 45).length / xs.length
      console.log(`seed ${universes[i].data.seed} first minds p10/p50/p90 ${f(quantile(xs, 0.1), 1)}/${f(med, 1)}/${f(quantile(xs, 0.9), 1)} min; under 30 ${pct(lo)} over 45 ${pct(hi)}`)
      u30 += lo * xs.length
      o45 += hi * xs.length
      n += xs.length
      if (judged && !(med >= CRITERIA.medianMin && med <= CRITERIA.medianMax)) {
        failures.push(`${mode}: seed ${universes[i].data.seed} median first minds ${f(med, 1)} outside ${CRITERIA.medianMin}-${CRITERIA.medianMax}`)
      }
    })
    const rate = at60.mS / at60.nS
    const ice = at60.ice / at60.minds
    const perUniverse = at60.minds / at60.universes
    console.log(`pooled first minds: under 30 ${pct(u30 / n)} over 45 ${pct(o45 / n)}; pooled median ${f(quantile(firsts.flat(), 0.5), 1)}`)
    deadEnds(universes, run)
    if (judged && (rate < CRITERIA.rateMin || rate > CRITERIA.rateMax)) failures.push(`${mode}: rate ${f(rate, 3)} outside ${CRITERIA.rateMin}-${CRITERIA.rateMax}`)
    if (judged && (ice < CRITERIA.iceMin || ice > CRITERIA.iceMax)) failures.push(`${mode}: under-ice share ${pct(ice)} outside ${pct(CRITERIA.iceMin)}-${pct(CRITERIA.iceMax)}`)
    if (judged && u30 / n > CRITERIA.under30Max) failures.push(`${mode}: pooled under 30 min ${pct(u30 / n)}`)
    if (judged && o45 / n > CRITERIA.over45Max) failures.push(`${mode}: pooled over 45 min ${pct(o45 / n)}`)
    if (perUniverse < CRITERIA.mindsLow || perUniverse > CRITERIA.mindsHigh) warnings.push(`${mode}: minds per universe ${f(perUniverse, 1)} outside ${CRITERIA.mindsLow}-${CRITERIA.mindsHigh} (warning only: it follows the world count)`)
  }
  for (const warning of warnings) {
    console.log(`WARNING ${warning}`)
  }
  console.log(failures.length === 0 ? 'CRITERIA PASS' : `CRITERIA FAIL:\n  ${failures.join('\n  ')}`)
  if (failures.length > 0) {
    process.exitCode = 1
  }
}

main()
