import { cosmicDrift, cosmicKick, drift, kick } from '../sim/integrator'
import type { CosmicFrame, Region } from './region'
import { noteVelocityEdits, processBoundaries, refreshStartKicks, saveKickVelocities } from './regionBlocks'
import type { StepProfiler } from './systems'

export function stepCosmic(region: Region, dt: number, cosmic: CosmicFrame, profiler: StepProfiler | null): void {
  if (region.blocks !== null) {
    throw new Error('block steps are not supported in the expanding box')
  }
  const t0 = region.epochElapsed
  cosmic.settle(region, t0)
  if (region.accelDirty) {
    refreshFresh(region, profiler)
  }
  if (profiler !== null) {
    profiler.begin('integrate')
  }
  cosmicKick(region.bodies, dt / 2, cosmic.hubble(t0))
  cosmicDrift(region.bodies, dt, cosmic.hubble(t0 + dt / 2))
  cosmic.settle(region, t0 + dt)
  if (profiler !== null) {
    profiler.end('integrate')
  }
  region.scheduler.run(region, 'afterDrift', dt, profiler)
  region.computeAccelerations()
  if (profiler !== null) {
    profiler.begin('integrate')
  }
  cosmicKick(region.bodies, dt / 2, cosmic.hubble(t0 + dt))
  if (profiler !== null) {
    profiler.end('integrate')
  }
}

export function resetSchedule(region: Region): void {
  const b = region.bodies
  const next = region.steps + 1
  for (let i = 0; i < b.count; i++) {
    b.lastStep[i] = next
    b.nextStep[i] = next
    b.rung[i] = 0
    b.touched[i] = 0
  }
  saveKickVelocities(region)
}

export function stepBlocks(region: Region, dt: number, profiler: StepProfiler | null): void {
  const n = region.steps
  noteVelocityEdits(region)
  if (region.accelDirty) {
    refreshStartKicks(region, n, profiler)
    region.accelDirty = false
  }
  if (profiler !== null) {
    profiler.begin('integrate')
  }
  kick(region.bodies, dt / 2)
  drift(region.bodies, dt)
  if (profiler !== null) {
    profiler.end('integrate')
  }
  saveKickVelocities(region)
  region.stepPhase = 1
  region.scheduler.run(region, 'afterDrift', dt, profiler)
  processBoundaries(region, n + 1, dt, profiler)
  region.accelDirty = false
}

/* Between steps a body keeps the acceleration of the last evaluation, so a removal or a mass change made by a pre or post system pulls from the next evaluation on. Only bodies added since then (ax = ay = 0 exactly, as Bodies.add leaves them) are evaluated now, gravity and force fields alike. */
function refreshFresh(region: Region, profiler: StepProfiler | null): void {
  const b = region.bodies
  const n = b.count
  const solver = region.solver
  region.accelDirty = false
  if (solver.computeDue === undefined) {
    region.computeAccelerations()
    return
  }
  if (region.maskScratch.length < n) {
    region.maskScratch = new Uint8Array(b.capacity)
    region.gxScratch = new Float64Array(b.capacity)
    region.gyScratch = new Float64Array(b.capacity)
  }
  const { maskScratch: fresh, gxScratch: keepX, gyScratch: keepY } = region
  const { ax, ay } = b
  let count = 0
  for (let i = 0; i < n; i++) {
    const f = ax[i] === 0 && ay[i] === 0 ? 1 : 0
    fresh[i] = f
    count += f
  }
  if (count === 0) {
    return
  }
  keepX.set(ax.subarray(0, n))
  keepY.set(ay.subarray(0, n))
  if (profiler !== null) {
    profiler.begin('gravity')
  }
  solver.computeDue(b, region.config.G, region.config.softening, fresh, ax, ay)
  if (profiler !== null) {
    profiler.end('gravity:fresh')
    profiler.begin('forces')
  }
  for (const force of region.forces) {
    force.apply(region)
  }
  for (let i = 0; i < n; i++) {
    if (fresh[i] === 0) {
      ax[i] = keepX[i]
      ay[i] = keepY[i]
    }
  }
  if (profiler !== null) {
    profiler.end('forces')
  }
}
