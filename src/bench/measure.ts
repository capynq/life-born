import { SIM } from '../config'
import { Region } from '../engine/region'
import { BarnesHutGravity } from '../sim/barnesHut'
import { Kind } from '../sim/bodies'
import { DirectGravity, type GravitySolver } from '../sim/gravity'

export const BENCH_SIZES = [500, 1000, 2000, 4000, 6000, 8000, 12000, 16000]
export const BENCH_BUDGETS_MS = [6, 12]

const WARMUP_STEPS = 5
const TIMED_STEPS = 20
const DIRECT_MAX_N = 4000
const TREE_THETA = 0.6
const CLUSTER_COUNT = 8
const CLUSTER_FIELD_RADIUS = 1000
const CLUSTER_SIGMA = 40
const DISC_RADIUS = 1500
const MAX_SPEED = 1

export interface MeasureRow {
  n: number
  directMs: number | null
  treeMs: number
}

export interface MeasureOptions {
  directMaxN?: number
  onRow?: (row: MeasureRow, done: number, total: number) => void
}

export type BenchMessage =
  | { type: 'progress'; row: MeasureRow; done: number; total: number }
  | { type: 'done'; rows: MeasureRow[] }

function populate(region: Region, n: number): void {
  const { rng } = region
  const clustered = Math.floor(n / 2)
  const centres: { x: number; y: number }[] = []
  for (let c = 0; c < CLUSTER_COUNT; c++) {
    const r = CLUSTER_FIELD_RADIUS * Math.sqrt(rng.next())
    const theta = 2 * Math.PI * rng.next()
    centres.push({ x: r * Math.cos(theta), y: r * Math.sin(theta) })
  }
  for (let i = 0; i < n; i++) {
    let x: number
    let y: number
    if (i < clustered) {
      const c = centres[i % CLUSTER_COUNT]
      x = c.x + CLUSTER_SIGMA * rng.gaussian()
      y = c.y + CLUSTER_SIGMA * rng.gaussian()
    } else {
      const r = DISC_RADIUS * Math.sqrt(rng.next())
      const theta = 2 * Math.PI * rng.next()
      x = r * Math.cos(theta)
      y = r * Math.sin(theta)
    }
    region.addBody({
      kind: Kind.Dust,
      x,
      y,
      vx: rng.range(-MAX_SPEED, MAX_SPEED),
      vy: rng.range(-MAX_SPEED, MAX_SPEED),
      mass: 1,
    })
  }
}

function timeSteps(n: number, solver: GravitySolver): number {
  const region = new Region(1, SIM, { solver })
  populate(region, n)
  for (let s = 0; s < WARMUP_STEPS; s++) {
    region.step()
  }
  const start = performance.now()
  for (let s = 0; s < TIMED_STEPS; s++) {
    region.step()
  }
  return (performance.now() - start) / TIMED_STEPS
}

export function measure(sizes: number[], options: MeasureOptions = {}): MeasureRow[] {
  const directMaxN = options.directMaxN ?? DIRECT_MAX_N
  const rows: MeasureRow[] = []
  for (const n of sizes) {
    const directMs = n <= directMaxN ? timeSteps(n, new DirectGravity()) : null
    const treeMs = timeSteps(n, new BarnesHutGravity(TREE_THETA))
    const row: MeasureRow = { n, directMs, treeMs }
    rows.push(row)
    options.onRow?.(row, rows.length, sizes.length)
  }
  return rows
}

export function formatRows(rows: MeasureRow[]): string {
  return rows
    .map((row) => {
      const direct = row.directMs === null ? 'skipped' : `${row.directMs.toFixed(2)}ms`
      return `N=${String(row.n).padEnd(6)} direct=${direct.padEnd(10)} tree=${row.treeMs.toFixed(2)}ms`
    })
    .join('\n')
}

export function formatReport(rows: MeasureRow[]): string {
  const budgets = BENCH_BUDGETS_MS.map((budget) => {
    const largest = rows.reduce<number | null>(
      (best, row) => (row.treeMs <= budget && (best === null || row.n > best) ? row.n : best),
      null,
    )
    return `max N tree <= ${budget}ms: ${largest ?? 'none'}`
  })
  return [formatRows(rows), '', ...budgets].join('\n')
}
