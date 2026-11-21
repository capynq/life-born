import { GAME_SIM } from '../config'
import { Bodies, Kind } from '../sim/bodies'
import { BarnesHutGravity } from '../sim/barnesHut'
import { DirectGravity } from '../sim/gravity'
import { LegacyBarnesHutGravity } from './legacyBarnesHut'

export interface SnapshotData {
  x: number[]
  y: number[]
  mass: number[]
  kind: number[]
}

export interface GravityCase {
  name: string
  snapshot: SnapshotData
}

export interface SplitSolver {
  build(b: Bodies): void
  evaluate(b: Bodies, G: number, softening: number): void
  readonly lastInteractions?: number
}

export interface GravityTarget {
  name: string
  create: () => SplitSolver
}

export interface GravityRow {
  case: string
  n: number
  solver: string
  buildMs: number
  forceMs: number
  totalMs: number
  interactionsPerBody: number | null
  weighted: number
  median: number
  p99: number
}

export interface GravityBenchOptions {
  warmups?: number
  runs?: number
  G?: number
  softening?: number
  clock?: () => number
}

export const GRAVITY_CASE_NAMES = ['clustered-300', 'clustered-600', 'uniform-3000']
const WARMUPS = 3
const RUNS = 15
const REPEATS = 4

export function bodiesFrom(snapshot: SnapshotData): Bodies {
  const bodies = new Bodies(Math.max(1, snapshot.x.length))
  for (let i = 0; i < snapshot.x.length; i++) {
    bodies.add({ kind: snapshot.kind[i] as Kind, x: snapshot.x[i], y: snapshot.y[i], mass: snapshot.mass[i] })
  }
  return bodies
}

export interface Accel {
  ax: Float64Array
  ay: Float64Array
}

export interface Accuracy {
  weighted: number
  median: number
  p99: number
}

function errorMagnitudes(reference: Accel, candidate: Accel, indices: number[]): number[] {
  return indices.map((i) => Math.hypot(candidate.ax[i] - reference.ax[i], candidate.ay[i] - reference.ay[i]))
}

function referenceMagnitudes(reference: Accel, indices: number[]): number[] {
  return indices.map((i) => Math.hypot(reference.ax[i], reference.ay[i]))
}

function rmsOver(values: number[]): number {
  return Math.sqrt(values.reduce((sum, v) => sum + v * v, 0) / values.length)
}

export function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)]
}

export function weightedError(reference: Accel, candidate: Accel, indices: number[]): number {
  const diffSq = errorMagnitudes(reference, candidate, indices).reduce((sum, v) => sum + v * v, 0)
  const refSq = referenceMagnitudes(reference, indices).reduce((sum, v) => sum + v * v, 0)
  return Math.sqrt(diffSq) / Math.sqrt(refSq)
}

export function relativeErrors(reference: Accel, candidate: Accel, indices: number[]): number[] {
  const diff = errorMagnitudes(reference, candidate, indices)
  const ref = referenceMagnitudes(reference, indices)
  return diff.map((d, k) => d / ref[k])
}

export function p99NormalizedError(reference: Accel, candidate: Accel, indices: number[], rmsIndices: number[]): number {
  const diff = errorMagnitudes(reference, candidate, indices)
  const scale = rmsOver(referenceMagnitudes(reference, rmsIndices))
  return percentile(diff.map((d) => d / scale), 0.99)
}

export function accuracy(reference: Accel, candidate: Accel, indices: number[]): Accuracy {
  return {
    weighted: weightedError(reference, candidate, indices),
    median: percentile(relativeErrors(reference, candidate, indices), 0.5),
    p99: p99NormalizedError(reference, candidate, indices, indices),
  }
}

export function allIndices(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i)
}

export function defaultTargets(): GravityTarget[] {
  return [
    { name: 'legacy', create: () => new LegacyBarnesHutGravity(0.6) },
    { name: 'tree', create: () => new BarnesHutGravity() },
  ]
}

export function runGravityBench(cases: GravityCase[], targets: GravityTarget[], options: GravityBenchOptions = {}): GravityRow[] {
  const warmups = options.warmups ?? WARMUPS
  const runs = options.runs ?? RUNS
  const G = options.G ?? GAME_SIM.G
  const softening = options.softening ?? GAME_SIM.softening
  const clock = options.clock ?? (() => performance.now())
  const rows: GravityRow[] = []
  for (const gravityCase of cases) {
    const bodies = bodiesFrom(gravityCase.snapshot)
    const n = bodies.count
    const indices = allIndices(n)
    new DirectGravity().compute(bodies, G, softening)
    const reference: Accel = { ax: bodies.ax.slice(0, n), ay: bodies.ay.slice(0, n) }
    for (const target of targets) {
      const solver = target.create()
      const buildTimes: number[] = []
      const forceTimes: number[] = []
      for (let r = 0; r < warmups + runs; r++) {
        const t0 = clock()
        for (let k = 0; k < REPEATS; k++) {
          solver.build(bodies)
        }
        const t1 = clock()
        for (let k = 0; k < REPEATS; k++) {
          solver.evaluate(bodies, G, softening)
        }
        const t2 = clock()
        if (r >= warmups) {
          buildTimes.push((t1 - t0) / REPEATS)
          forceTimes.push((t2 - t1) / REPEATS)
        }
      }
      const candidate: Accel = { ax: bodies.ax.slice(0, n), ay: bodies.ay.slice(0, n) }
      const acc = accuracy(reference, candidate, indices)
      const buildMs = percentile(buildTimes, 0.5)
      const forceMs = percentile(forceTimes, 0.5)
      rows.push({
        case: gravityCase.name,
        n,
        solver: target.name,
        buildMs,
        forceMs,
        totalMs: buildMs + forceMs,
        interactionsPerBody: solver.lastInteractions === undefined || n === 0 ? null : solver.lastInteractions / n,
        weighted: acc.weighted,
        median: acc.median,
        p99: acc.p99,
      })
    }
  }
  return rows
}

function cell(value: string, width: number): string {
  return value.padEnd(width)
}

export function formatGravityRows(rows: GravityRow[]): string {
  const lines: string[] = []
  const cases = [...new Set(rows.map((row) => row.case))]
  for (const name of cases) {
    const group = rows.filter((row) => row.case === name)
    const baseline = group[0]
    lines.push(`${name} (N=${group[0].n})`)
    lines.push(
      [cell('solver', 14), cell('build', 9), cell('force', 9), cell('total', 9), cell('speedup', 9), cell('inter/b', 9), cell('E_w', 10), cell('median', 10), cell('p99', 10)].join(''),
    )
    for (const row of group) {
      const speedup = baseline.totalMs / row.totalMs
      lines.push(
        [
          cell(row.solver, 14),
          cell(row.buildMs.toFixed(3), 9),
          cell(row.forceMs.toFixed(3), 9),
          cell(row.totalMs.toFixed(3), 9),
          cell(`${speedup.toFixed(2)}x`, 9),
          cell(row.interactionsPerBody === null ? 'n/a' : row.interactionsPerBody.toFixed(1), 9),
          cell(row.weighted.toExponential(2), 10),
          cell(row.median.toExponential(2), 10),
          cell(row.p99.toExponential(2), 10),
        ].join(''),
      )
    }
    lines.push('')
  }
  return lines.join('\n').trimEnd()
}

export const MISSING_BENCH_MESSAGE = 'No benchmark data in out/bench. Run `bun scripts/snapshot.ts` to create it.'

export function benchResponseOk(ok: boolean, contentType: string | null): boolean {
  return ok && (contentType ?? '').includes('json')
}

export type GravityMessage = { type: 'done'; rows: GravityRow[] } | { type: 'failed'; message: string; missing?: boolean }
