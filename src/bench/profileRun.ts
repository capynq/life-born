import { Kind } from '../sim/bodies'
import { bodyStateHash } from '../sim/stateHash'
import type { AutoGravity } from '../sim/autoGravity'
import { createGameRegion } from '../worker/simHost'
import { haloRecords } from '../features/halos/model'
import { Profiler } from './profiler'

export const PROFILE_CHECKPOINT_S = 60
export const PROFILE_STEP_LABEL = 'step'
const LABEL_MIN_WIDTH = 24
const COLUMN_WIDTH = 10
const TOP_N = 3

export interface ProfileLabelRow {
  label: string
  msPerStep: number
  callsPerStep: number
}

export interface ProfileCheckpoint {
  simTime: number
  steps: number
  bodies: number
  hash: string
  dust: number
  stars: number
  darkMatter: number
  halos: number
  haloMass: number
  meanStepMs: number
  unattributedMsPerStep: number
  labels: ProfileLabelRow[]
}

export interface ProfileRun {
  seed: number
  duration: number
  dt: number
  runtime: string
  checkpoints: ProfileCheckpoint[]
  stopReason?: string
  gravityThreads: number
  pooledEvaluations: number
}

export interface ProfileOptions {
  seed: number
  duration: number
  runtime: string
  clock?: () => number
  onCheckpoint?: (checkpoint: ProfileCheckpoint) => void
  checkpointS?: number
  stopMeanMs?: number
  wallLimitS?: number
  threads?: number
  cosmos?: boolean
}

export interface ProfileStart {
  type: 'start'
  seed: number
  duration: number
}

export type ProfileMessage =
  | { type: 'checkpoint'; checkpoint: ProfileCheckpoint }
  | { type: 'done'; run: ProfileRun }

function countKinds(kind: Uint8Array, count: number): { dust: number; stars: number; darkMatter: number } {
  let dust = 0
  let stars = 0
  let darkMatter = 0
  for (let i = 0; i < count; i++) {
    const k = kind[i]
    if (k === Kind.Dust) {
      dust++
    } else if (k === Kind.Star) {
      stars++
    } else if (k === Kind.DarkMatter) {
      darkMatter++
    }
  }
  return { dust, stars, darkMatter }
}

export function runProfile(options: ProfileOptions): ProfileRun {
  const clock = options.clock ?? (() => performance.now())
  const region = createGameRegion(options.seed, { threads: options.threads ?? 0, cosmos: options.cosmos })
  const profiler = new Profiler(clock)
  region.profiler = profiler
  region.enqueue({ type: 'bang' })

  const dt = region.config.dt
  const totalSteps = Math.round(options.duration / dt)
  const windowSteps = Math.round((options.checkpointS ?? PROFILE_CHECKPOINT_S) / dt)
  const wallStart = clock()
  const wallLimitMs = options.wallLimitS === undefined ? Infinity : options.wallLimitS * 1000
  const checkpoints: ProfileCheckpoint[] = []
  let windowStart = 0
  let stopReason: string | undefined

  for (let s = 1; s <= totalSteps; s++) {
    if (clock() - wallStart >= wallLimitMs) {
      stopReason = `wall limit ${options.wallLimitS}s reached at sim t=${Math.round(region.time)}s`
      break
    }
    profiler.begin(PROFILE_STEP_LABEL)
    region.step()
    profiler.end(PROFILE_STEP_LABEL)

    const steps = s - windowStart
    if (steps !== windowSteps && s !== totalSteps) {
      continue
    }
    const { bodies } = region
    const kinds = countKinds(bodies.kind, bodies.count)
    const records = haloRecords(region)
    const snapshot = profiler.snapshot()
    const stepTotal = snapshot.find((row) => row.label === PROFILE_STEP_LABEL)?.ms ?? 0
    const labels = snapshot
      .filter((row) => row.label !== PROFILE_STEP_LABEL)
      .map((row) => ({ label: row.label, msPerStep: row.ms / steps, callsPerStep: row.calls / steps }))
    const attributed = labels.reduce((sum, row) => sum + row.msPerStep, 0)
    const checkpoint: ProfileCheckpoint = {
      simTime: Math.round(region.time),
      steps,
      bodies: bodies.count,
      hash: bodyStateHash(bodies),
      dust: kinds.dust,
      stars: kinds.stars,
      darkMatter: kinds.darkMatter,
      halos: records.length,
      haloMass: records.reduce((sum, rec) => sum + rec.M, 0),
      meanStepMs: stepTotal / steps,
      unattributedMsPerStep: stepTotal / steps - attributed,
      labels,
    }
    checkpoints.push(checkpoint)
    options.onCheckpoint?.(checkpoint)
    profiler.reset()
    windowStart = s
    if (options.stopMeanMs !== undefined && checkpoint.meanStepMs > options.stopMeanMs) {
      stopReason = `mean step ${checkpoint.meanStepMs.toFixed(3)}ms exceeded ${options.stopMeanMs}ms at sim t=${checkpoint.simTime}s`
      break
    }
  }

  const gravity = region.solver as AutoGravity
  const gravityThreads = gravity.helperCount
  const pooledEvaluations = gravity.pooledEvaluations
  gravity.dispose()
  return {
    gravityThreads,
    pooledEvaluations,
    seed: options.seed,
    duration: options.duration,
    dt,
    runtime: options.runtime,
    checkpoints,
    stopReason,
  }
}

export function formatCheckpointLine(cp: ProfileCheckpoint): string {
  const top = [...cp.labels]
    .sort((a, b) => b.msPerStep - a.msPerStep)
    .slice(0, TOP_N)
    .map((row) => `${row.label}=${row.msPerStep.toFixed(3)}`)
    .join(', ')
  return `t=${cp.simTime}s steps=${cp.steps} bodies=${cp.bodies} dust=${cp.dust} stars=${cp.stars} dm=${cp.darkMatter} halos=${cp.halos} halo-mass=${cp.haloMass.toFixed(1)} mean=${cp.meanStepMs.toFixed(3)}ms | ${top}`
}

function labelWidth(run: ProfileRun): number {
  let width = LABEL_MIN_WIDTH
  for (const cp of run.checkpoints) {
    for (const row of cp.labels) {
      width = Math.max(width, row.label.length)
    }
  }
  return width
}

function cell(value: string): string {
  return value.padStart(COLUMN_WIDTH)
}

export function formatProfile(run: ProfileRun): string {
  const cps = run.checkpoints
  const width = labelWidth(run)
  const lines: string[] = []
  lines.push(`profile seed=${run.seed} duration=${run.duration}s dt=${run.dt.toFixed(4)}s runtime=${run.runtime}`)
  if (run.stopReason !== undefined) {
    lines.push(`stopped: ${run.stopReason}`)
  }
  lines.push('')
  lines.push(`${'sim t (s)'.padEnd(width)}${cps.map((cp) => cell(String(cp.simTime))).join('')}`)
  lines.push(`${'bodies'.padEnd(width)}${cps.map((cp) => cell(String(cp.bodies))).join('')}`)
  lines.push(`${'dust'.padEnd(width)}${cps.map((cp) => cell(String(cp.dust))).join('')}`)
  lines.push(`${'stars'.padEnd(width)}${cps.map((cp) => cell(String(cp.stars))).join('')}`)
  lines.push(`${'dark matter'.padEnd(width)}${cps.map((cp) => cell(String(cp.darkMatter))).join('')}`)
  lines.push(`${'halos'.padEnd(width)}${cps.map((cp) => cell(String(cp.halos))).join('')}`)
  lines.push(`${'halo mass'.padEnd(width)}${cps.map((cp) => cell(cp.haloMass.toFixed(1))).join('')}`)
  lines.push(`${'steps in window'.padEnd(width)}${cps.map((cp) => cell(String(cp.steps))).join('')}`)
  lines.push(`${'MEAN STEP (ms)'.padEnd(width)}${cps.map((cp) => cell(cp.meanStepMs.toFixed(3))).join('')}`)
  lines.push('')
  lines.push('ms per step, by label'.padEnd(width))

  const totals = new Map<string, number>()
  for (const cp of cps) {
    for (const row of cp.labels) {
      totals.set(row.label, (totals.get(row.label) ?? 0) + row.msPerStep)
    }
  }
  const order = [...totals.keys()].sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0))
  for (const label of order) {
    const values = cps.map((cp) => {
      const row = cp.labels.find((r) => r.label === label)
      return cell(row ? row.msPerStep.toFixed(3) : '-')
    })
    lines.push(`${label.padEnd(width)}${values.join('')}`)
  }
  lines.push(`${'unattributed'.padEnd(width)}${cps.map((cp) => cell(cp.unattributedMsPerStep.toFixed(3))).join('')}`)
  lines.push('')
  lines.push('calls per step (first checkpoint window)')
  const first = cps[0]
  if (first) {
    for (const row of first.labels) {
      lines.push(`  ${row.label.padEnd(width)}${cell(row.callsPerStep.toFixed(3))}`)
    }
  }
  lines.push('')
  lines.push(`top ${TOP_N} labels by ms/step, per checkpoint:`)
  for (const cp of cps) {
    const top = [...cp.labels].sort((a, b) => b.msPerStep - a.msPerStep).slice(0, TOP_N)
    const summary = top.map((row) => `${row.label}=${row.msPerStep.toFixed(3)}`).join(', ')
    lines.push(`  t=${cp.simTime}s bodies=${cp.bodies}: ${summary}`)
  }
  return lines.join('\n')
}
