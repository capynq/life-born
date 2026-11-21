import { alignedRung, gravityRung, type BlockSettings } from '../sim/blockSteps'
import { kick } from '../sim/integrator'
import type { Region } from './region'
import type { StepProfiler } from './systems'

export function refreshStartKicks(region: Region, n: number, profiler: StepProfiler | null): void {
  const b = region.bodies
  const count = b.count
  ensureScratch(region, count)
  const mask = region.maskScratch
  const { lastStep, nextStep, heldX, heldY, ax, ay } = b
  let any = false
  for (let i = 0; i < count; i++) {
    const on = lastStep[i] === n ? 1 : 0
    mask[i] = on
    any = any || on === 1
  }
  ax.fill(0, 0, count)
  ay.fill(0, 0, count)
  if (any) {
    if (profiler !== null) {
      profiler.begin('gravity')
    }
    dueGravity(region, mask, ax, ay)
    if (profiler !== null) {
      profiler.end('gravity')
    }
    for (let i = 0; i < count; i++) {
      if (mask[i] === 0) {
        continue
      }
      const scale = 2 ** b.rung[i]
      heldX[i] = ax[i]
      heldY[i] = ay[i]
      ax[i] *= scale
      ay[i] *= scale
      nextStep[i] = n + scale
    }
  }
  applyForces(region, profiler)
}

export function processBoundaries(region: Region, boundary: number, dt: number, profiler: StepProfiler | null): void {
  const b = region.bodies
  const count = b.count
  noteVelocityEdits(region)
  ensureScratch(region, count)
  const { mass, kind, evalMass, evalKind, lastStep, nextStep, rung, heldX, heldY, ax, ay, vx, vy, touched } = b
  const mask = region.maskScratch
  const gx = region.gxScratch
  const gy = region.gyScratch
  const newRung = region.rungScratch
  const settings = region.blocks as BlockSettings
  const halfDt = dt / 2
  let any = false
  for (let i = 0; i < count; i++) {
    const forced = mass[i] !== evalMass[i] || kind[i] !== evalKind[i] || touched[i] !== 0
    const on = forced || nextStep[i] <= boundary ? 1 : 0
    mask[i] = on
    any = any || on === 1
  }
  ax.fill(0, 0, count)
  ay.fill(0, 0, count)
  if (any) {
    if (profiler !== null) {
      profiler.begin('gravity')
    }
    dueGravity(region, mask, ax, ay)
    const cap = alignedRung(boundary, settings.maxRung)
    for (let i = 0; i < count; i++) {
      if (mask[i] === 0) {
        continue
      }
      gx[i] = ax[i]
      gy[i] = ay[i]
      const forced = mass[i] !== evalMass[i] || kind[i] !== evalKind[i] || touched[i] !== 0
      const speed2 = vx[i] * vx[i] + vy[i] * vy[i]
      const r = forced ? 0 : Math.min(gravityRung(gx[i] * gx[i] + gy[i] * gy[i], speed2, dt, region.config.softening, settings), cap)
      newRung[i] = r
      const scale = 2 ** r
      ax[i] = gx[i] * scale
      ay[i] = gy[i] * scale
    }
    if (profiler !== null) {
      profiler.end('gravity')
    }
  }
  applyForces(region, profiler)
  if (profiler !== null) {
    profiler.begin('integrate')
  }
  kick(b, halfDt)
  for (let i = 0; i < count; i++) {
    if (mask[i] === 0) {
      continue
    }
    const r = newRung[i]
    const length = 2 ** r
    const prev = boundary - lastStep[i]
    const oldLength = nextStep[i] - lastStep[i]
    if (prev !== length || oldLength !== prev) {
      vx[i] += halfDt * (gx[i] * (prev - length) - heldX[i] * (oldLength - prev))
      vy[i] += halfDt * (gy[i] * (prev - length) - heldY[i] * (oldLength - prev))
    }
    lastStep[i] = boundary
    nextStep[i] = boundary + length
    rung[i] = r
    heldX[i] = gx[i]
    heldY[i] = gy[i]
    evalMass[i] = mass[i]
    evalKind[i] = kind[i]
    touched[i] = 0
  }
  saveKickVelocities(region)
  if (profiler !== null) {
    profiler.end('integrate')
  }
}

export function noteVelocityEdits(region: Region): void {
  const b = region.bodies
  const { vx, vy, kickVx, kickVy, touched } = b
  for (let i = 0; i < b.count; i++) {
    if (vx[i] !== kickVx[i] || vy[i] !== kickVy[i]) {
      touched[i] = 1
    }
  }
}

export function saveKickVelocities(region: Region): void {
  const b = region.bodies
  const { vx, vy, kickVx, kickVy } = b
  for (let i = 0; i < b.count; i++) {
    kickVx[i] = vx[i]
    kickVy[i] = vy[i]
  }
}

function dueGravity(region: Region, mask: Uint8Array, ax: Float64Array, ay: Float64Array): void {
  const solver = region.solver
  if (solver.computeDue === undefined) {
    throw new Error('block steps need a gravity solver with computeDue')
  }
  solver.computeDue(region.bodies, region.config.G, region.config.softening, mask, ax, ay)
}

function applyForces(region: Region, profiler: StepProfiler | null): void {
  if (profiler !== null) {
    profiler.begin('forces')
  }
  for (const force of region.forces) {
    force.apply(region)
  }
  if (profiler !== null) {
    profiler.end('forces')
  }
}

function ensureScratch(region: Region, count: number): void {
  if (region.maskScratch.length >= count) {
    return
  }
  const capacity = Math.max(count, region.bodies.capacity)
  region.maskScratch = new Uint8Array(capacity)
  region.rungScratch = new Uint8Array(capacity)
  region.gxScratch = new Float64Array(capacity)
  region.gyScratch = new Float64Array(capacity)
}
