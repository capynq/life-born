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
    region.computeAccelerations()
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
