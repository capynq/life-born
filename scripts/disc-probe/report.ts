import { env, POST_SECONDS, THRESHOLDS, SUMMARY_TIMES, VARIANTS } from './config'
import { type Tally, type Kin, type Sample, type VariantRun } from './types'
import { median } from './measure'

export function fmt(x: number, digits = 2): string {
  if (Number.isNaN(x)) {
    return 'n/a'
  }
  if (x === Infinity) {
    return 'never'
  }
  return x.toFixed(digits)
}

function fmtSeconds(t: number): string {
  return Number.isFinite(t) ? `${t.toFixed(0)}s` : Number.isNaN(t) ? 'n/a' : 'never'
}

const CELLS: { head: string; width: number; digits: number }[] = [
  { head: 't', width: 4, digits: 0 },
  { head: 'surv', width: 4, digits: 0 },
  { head: 'a.vr', width: 7, digits: 3 },
  { head: 'a.vrR', width: 7, digits: 3 },
  { head: 'a.vt', width: 7, digits: 3 },
  { head: 'a.vtR', width: 7, digits: 3 },
  { head: 'a.sig', width: 7, digits: 2 },
  { head: 'a.v/s', width: 7, digits: 2 },
  { head: 'b.vr', width: 7, digits: 3 },
  { head: 'b.vrR', width: 7, digits: 3 },
  { head: 'b.vt', width: 7, digits: 3 },
  { head: 'b.vtR', width: 7, digits: 3 },
  { head: 'b.sig', width: 7, digits: 2 },
  { head: 'b.v/s', width: 7, digits: 2 },
  { head: 'rHalf', width: 6, digits: 1 },
  { head: 'inR90b', width: 7, digits: 3 },
  { head: 'off/Rd', width: 7, digits: 3 },
  { head: 'dvRel', width: 7, digits: 3 },
  { head: 'ssPP', width: 5, digits: 0 },
  { head: 'ssPX', width: 5, digits: 0 },
  { head: 'BH', width: 4, digits: 0 },
  { head: 'other', width: 6, digits: 0 },
  { head: 'discAll', width: 7, digits: 0 },
  { head: 'coll100', width: 8, digits: 3 },
]

function tableHeader(): string {
  return CELLS.map((c) => c.head.padStart(c.width)).join(' ')
}

function tableLine(values: number[]): string {
  return values.map((v, i) => fmt(v, CELLS[i].digits).padStart(CELLS[i].width)).join(' ')
}

function discRates(run: VariantRun): number[] {
  return run.rows.map((row, k) => {
    if (k === 0) {
      return NaN
    }
    const prev = run.rows[k - 1]
    const starSeconds = ((prev.survivors + row.survivors) / 2) * (row.t - prev.t)
    return starSeconds > 0 ? (row.losses.discAll - prev.losses.discAll) / (starSeconds / 100) : NaN
  })
}

function starSecondsOf(run: VariantRun): number {
  let total = 0
  for (let k = 1; k < run.rows.length; k++) {
    const prev = run.rows[k - 1]
    const row = run.rows[k]
    total += ((prev.survivors + row.survivors) / 2) * (row.t - prev.t)
  }
  return total
}

function kinValues(k: Kin): number[] {
  return [k.vr, k.vrRms, k.vt, k.vtRes, k.sigma, k.vOverSigma]
}

function valuesOf(row: Sample, rate: number): number[] {
  const l = row.losses
  return [
    row.t,
    row.survivors,
    ...kinValues(row.a),
    ...kinValues(row.b),
    row.rHalf,
    row.inR90,
    row.offset,
    row.dvRel,
    l.ssProbePair,
    l.ssProbeOther,
    l.blackHole,
    l.other,
    l.discAll,
    rate,
  ]
}

function seriesOf(run: VariantRun): number[][] {
  const rates = discRates(run)
  return run.rows.map((row, k) => valuesOf(row, rates[k]))
}

export function printRun(run: VariantRun): void {
  if (!run.available) {
    console.log(`seed ${run.seed} variant ${run.name}: n/a (no candidate halo)`)
    return
  }
  const hole = run.hole === null ? 'none' : `mass ${fmt(run.hole, 1)}`
  const cut = run.truncatedAt === null ? '' : ` WALL-CAP at ${run.truncatedAt}s`
  console.log(
    `seed ${run.seed} variant ${run.name}: halo members ${run.members} r90 ${fmt(run.r90, 1)} BH-in-r90 ${hole} pruned ${run.pruned} Rd ${fmt(run.rd, 1)} vc(Rd) ${fmt(run.vcRd, 3)} period ${fmt(run.period, 1)}s core-offset/vc(Rd) ${fmt(run.coreOffset, 3)} probes ${run.probes} probe-mass ${fmt(run.probeMass, 1)} enclosed-mass-in-Rd ${fmt(run.fieldMass, 1)} launch a_in/(vc^2/r) ${fmt(run.launchRatio, 3)} wall ${run.wall.toFixed(0)}s${cut}`,
  )
  console.log(tableHeader())
  for (const values of seriesOf(run)) {
    console.log(tableLine(values))
  }
}

function firstBelow(rows: Sample[], pick: (row: Sample) => number, threshold: number): number {
  const hit = rows.find((row) => Number.isFinite(pick(row)) && pick(row) < threshold)
  return hit === undefined ? Infinity : hit.t
}

function atCheckpoint(group: VariantRun[], t: number, pick: (row: Sample) => number): number {
  return median(
    group.map((r) => {
      const row = r.rows.find((x) => x.t === t)
      return row === undefined ? NaN : pick(row)
    }),
  )
}

export function summarize(runs: VariantRun[]): void {
  for (const spec of VARIANTS) {
    const group = runs.filter((r) => r.name === spec.name && r.available)
    if (group.length === 0) {
      continue
    }
    const seeds = group.map((r) => r.seed).join(',')
    const pickB = (row: Sample): number => row.b.vOverSigma
    const pickA = (row: Sample): number => row.a.vOverSigma
    console.log(`${spec.name} seeds [${seeds}]  Rd ${fmt(median(group.map((r) => r.rd)), 1)}  period ${fmt(median(group.map((r) => r.period)), 1)}s  probe-mass ${fmt(median(group.map((r) => r.probeMass)), 1)}  enclosed-in-Rd ${fmt(median(group.map((r) => r.fieldMass)), 1)}  launch-ratio ${fmt(median(group.map((r) => r.launchRatio)), 3)}  pruned ${fmt(median(group.map((r) => r.pruned)), 0)}`)
    console.log(`  frame b (probe CM) v/sig at t=0 median ${fmt(atCheckpoint(group, 0, pickB), 2)}`)
    for (const threshold of THRESHOLDS) {
      const times = group.map((r) => firstBelow(r.rows, pickB, threshold))
      const orbits = group.map((r, k) => (Number.isFinite(times[k]) ? times[k] / r.period : Infinity))
      console.log(`  b v/sig < ${threshold}: median ${fmtSeconds(median(times))} = ${fmt(median(orbits), 2)} orb  per-seed ${times.map(fmtSeconds).join(' ')}  orbits ${orbits.map((o) => fmt(o, 2)).join(' ')}`)
    }
    for (const threshold of [1.0]) {
      const times = group.map((r) => firstBelow(r.rows, pickA, threshold))
      console.log(`  a v/sig < ${threshold}: median ${fmtSeconds(median(times))}  per-seed ${times.map(fmtSeconds).join(' ')}`)
    }
    for (const t of SUMMARY_TIMES) {
      console.log(
        `  t=${t}: b v/sig ${fmt(atCheckpoint(group, t, pickB), 2)}  a v/sig ${fmt(atCheckpoint(group, t, pickA), 2)}  inR90(b) ${fmt(atCheckpoint(group, t, (row) => row.inR90), 3)}  rHalf(b) ${fmt(atCheckpoint(group, t, (row) => row.rHalf), 1)}  survivors ${fmt(atCheckpoint(group, t, (row) => row.survivors), 0)}`,
      )
    }
    if (group.some((r) => Number.isFinite(r.rows[0].hostRHalf))) {
      for (const t of [0, 120, 300, 600]) {
        console.log(`  host t=${t}: r_half ${fmt(atCheckpoint(group, t, (row) => row.hostRHalf), 1)}  CM drift from centre ${fmt(atCheckpoint(group, t, (row) => row.hostDrift), 2)}`)
      }
    }
    console.log(`  ms/step median ${fmt(median(group.map((r) => (r.wall / (POST_SECONDS * 30)) * 1000)), 2)}`)
    if (env.PERSEED !== undefined) {
      for (const r of group) {
        const bh = r.hole === null ? 'none' : `mass ${fmt(r.hole, 1)} at ${fmt(r.holeDist, 1)} from centre`
        console.log(
          `  seed ${r.seed}: BH-in-r90 ${bh} | b<3 ${fmtSeconds(firstBelow(r.rows, pickB, 3))} | b<1.5 ${fmtSeconds(firstBelow(r.rows, pickB, 1.5))} | b<1 ${fmtSeconds(firstBelow(r.rows, pickB, 1))} | b v/s 120/300/600 ${fmt(r.rows.find((x) => x.t === 120)?.b.vOverSigma ?? NaN, 2)}/${fmt(r.rows.find((x) => x.t === 300)?.b.vOverSigma ?? NaN, 2)}/${fmt(r.rows.find((x) => x.t === 600)?.b.vOverSigma ?? NaN, 2)} | survivors600 ${r.rows[r.rows.length - 1].survivors} | inR90(b) 600 ${fmt(r.rows[r.rows.length - 1].inR90, 3)}`,
        )
      }
    }
    const survivorsEnd = group.map((r) => r.rows[r.rows.length - 1].survivors)
    const finals = group.map((r) => r.rows[r.rows.length - 1].losses)
    const pool = (pick: (t: Tally) => number): number => finals.reduce((sum, t) => sum + pick(t), 0)
    const events = pool((t) => t.ssProbePair + t.ssProbeOther)
    const removals = pool((t) => 2 * t.ssProbePair + t.ssProbeOther + t.blackHole + t.other)
    const starSeconds = group.reduce((sum, r) => sum + starSecondsOf(r), 0)
    console.log(
      `  survivors at end per seed ${survivorsEnd.join(' ')} (median ${fmt(median(survivorsEnd), 0)}); collisions ${events} (probe-probe ${pool((t) => t.ssProbePair)}, probe-other ${pool((t) => t.ssProbeOther)}); removals ${removals}; collisions per star per 100 s ${fmt(events / (starSeconds / 100), 4)}; wall-capped ${group.filter((r) => r.truncatedAt !== null).map((r) => `seed ${r.seed} at ${r.truncatedAt}s`).join('; ') || 'none'}`,
    )
  }
}
