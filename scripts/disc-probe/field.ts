import { EXPANSION, GAME_SIM } from '../../src/config'
import type { Region } from '../../src/engine/region'
import type { ForceField, System } from '../../src/engine/systems'
import { type Bodies, Kind } from '../../src/sim/bodies'
import { type Halo } from '../../src/sim/fof'
import { centreOf } from '../discSpin'
import { FINE_STEP_SECONDS, FINE_UNTIL_SECONDS, COARSE_STEP_SECONDS, SHRINK, CORE_FRACTION, SOFTENING, FIELD_BINS } from './config'
import { type Candidate, type Profile, type MassAt, type FieldTable, type Centre } from './types'

export function advance(region: Region, seconds: number): void {
  const steps = Math.round(seconds / GAME_SIM.dt)
  for (let s = 0; s < steps; s++) {
    region.step()
  }
}

export function checkpointTimes(post: number): number[] {
  const times = [0]
  for (let t = FINE_STEP_SECONDS; t <= Math.min(FINE_UNTIL_SECONDS, post); t += FINE_STEP_SECONDS) {
    times.push(t)
  }
  for (let t = FINE_UNTIL_SECONDS + COARSE_STEP_SECONDS; t <= post; t += COARSE_STEP_SECONDS) {
    times.push(t)
  }
  return times
}

function robustCentre(bodies: Bodies, halo: Halo): { cx: number; cy: number } {
  let cx = halo.cx
  let cy = halo.cy
  let radius = halo.radius90
  const floor = CORE_FRACTION * halo.radius90
  do {
    let total = 0
    let sx = 0
    let sy = 0
    for (let i = 0; i < bodies.count; i++) {
      if (Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy) < radius) {
        const m = bodies.mass[i]
        total += m
        sx += m * bodies.x[i]
        sy += m * bodies.y[i]
      }
    }
    if (total > 0) {
      cx = sx / total
      cy = sy / total
    }
    radius *= SHRINK
  } while (radius >= floor)
  return { cx, cy }
}

export function candidateOf(bodies: Bodies, halo: Halo): Candidate {
  const { cx, cy } = robustCentre(bodies, halo)
  let hole: number | null = null
  let holeDist = NaN
  for (let i = 0; i < bodies.count; i++) {
    const dist = Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy)
    if (bodies.kind[i] === Kind.BlackHole && dist < halo.radius90 && (hole === null || bodies.mass[i] > hole)) {
      hole = bodies.mass[i]
      holeDist = dist
    }
  }
  return { halo, cx, cy, hole, holeDist }
}

export function enclosedProfile(bodies: Bodies, cx: number, cy: number): Profile {
  const n = bodies.count
  const dist = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    dist[i] = Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy)
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => dist[a] - dist[b])
  const radii = new Float64Array(n)
  const cumulative = new Float64Array(n)
  let acc = 0
  order.forEach((i, k) => {
    acc += bodies.mass[i]
    radii[k] = dist[i]
    cumulative[k] = acc
  })
  return { radii, cumulative }
}

export function enclosedMass(profile: Profile, r: number): number {
  let lo = 0
  let hi = profile.radii.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (profile.radii[mid] < r) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo === 0 ? 0 : profile.cumulative[lo - 1]
}

export function probeEnclosedFraction(x: number): number {
  return 1 - (1 + x) * Math.exp(-x)
}

export function circularSpeed(massAt: MassAt, r: number): number {
  const r2 = r * r
  return Math.sqrt((GAME_SIM.G * massAt(r) * r2) / Math.pow(r2 + SOFTENING * SOFTENING, 1.5))
}

function tabulateField(bodies: Bodies, members: number[], cx: number, cy: number): FieldTable {
  const entries: { r: number; m: number }[] = []
  for (const id of members) {
    const i = bodies.indexOf(id)
    if (i >= 0) {
      entries.push({ r: Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy), m: bodies.mass[i] })
    }
  }
  entries.sort((a, b) => a.r - b.r)
  const reach = entries.length > 0 ? entries[entries.length - 1].r : 0
  const enclosed = new Float64Array(FIELD_BINS + 1)
  let p = 0
  let acc = 0
  for (let k = 0; k <= FIELD_BINS; k++) {
    const edge = (k * reach) / FIELD_BINS
    while (p < entries.length && entries[p].r <= edge) {
      acc += entries[p].m
      p++
    }
    enclosed[k] = acc
  }
  return { reach, enclosed, total: acc }
}

export function fieldEnclosed(table: FieldTable, r: number): number {
  if (r >= table.reach) {
    return table.total
  }
  const x = (r / table.reach) * FIELD_BINS
  const k = Math.floor(x)
  return table.enclosed[k] + (table.enclosed[k + 1] - table.enclosed[k]) * (x - k)
}

export function absorbHaloIntoField(region: Region, halo: Halo, cx: number, cy: number): FieldTable {
  const table = tabulateField(region.bodies, halo.members, cx, cy)
  for (const id of halo.members) {
    const i = region.bodies.indexOf(id)
    if (i >= 0) {
      region.removeBody(i)
    }
  }
  return table
}

function expansionAccelerationAt(x: number, y: number): { ax: number; ay: number } {
  let ax = EXPANSION.lambda * x
  let ay = EXPANSION.lambda * y
  const r = Math.hypot(x, y)
  if (r > EXPANSION.boundaryRadius) {
    const f = (-EXPANSION.boundaryStiffness * (r - EXPANSION.boundaryRadius)) / r
    ax += f * x
    ay += f * y
  }
  return { ax, ay }
}

export function smoothHalo(table: FieldTable, centre: Centre): { field: ForceField; system: System } {
  const field: ForceField = {
    id: 'probe.smoothHalo',
    apply(region: Region): void {
      const { bodies, config } = region
      const eps2 = config.softening * config.softening
      for (let i = 0; i < bodies.count; i++) {
        const dx = bodies.x[i] - centre.x
        const dy = bodies.y[i] - centre.y
        const r2 = dx * dx + dy * dy
        const f = (config.G * fieldEnclosed(table, Math.sqrt(r2))) / Math.pow(r2 + eps2, 1.5)
        bodies.ax[i] -= f * dx
        bodies.ay[i] -= f * dy
      }
    },
  }
  const system: System = {
    id: 'probe.smoothCentre',
    phase: 'post',
    order: 1000,
    update(region: Region, dt: number): void {
      const { bodies, config } = region
      const eps2 = config.softening * config.softening
      let ax = 0
      let ay = 0
      for (let i = 0; i < bodies.count; i++) {
        const dx = bodies.x[i] - centre.x
        const dy = bodies.y[i] - centre.y
        const f = (config.G * bodies.mass[i]) / Math.pow(dx * dx + dy * dy + eps2, 1.5)
        ax += f * dx
        ay += f * dy
      }
      const external = expansionAccelerationAt(centre.x, centre.y)
      centre.vx += (ax + external.ax) * dt
      centre.vy += (ay + external.ay) * dt
      centre.x += centre.vx * dt
      centre.y += centre.vy * dt
    },
  }
  return { field, system }
}

export function meanVelocityWithin(bodies: Bodies, cx: number, cy: number, radius: number): { vx: number; vy: number } {
  let total = 0
  let vx = 0
  let vy = 0
  for (let i = 0; i < bodies.count; i++) {
    if (Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy) < radius) {
      const m = bodies.mass[i]
      total += m
      vx += m * bodies.vx[i]
      vy += m * bodies.vy[i]
    }
  }
  return total > 0 ? { vx: vx / total, vy: vy / total } : { vx: 0, vy: 0 }
}

export function haloVelocity(bodies: Bodies, halo: Halo): { vx: number; vy: number } {
  let total = 0
  let vx = 0
  let vy = 0
  for (const id of halo.members) {
    const i = bodies.indexOf(id)
    if (i < 0) {
      continue
    }
    const m = bodies.mass[i]
    total += m
    vx += m * bodies.vx[i]
    vy += m * bodies.vy[i]
  }
  return total > 0 ? { vx: vx / total, vy: vy / total } : { vx: 0, vy: 0 }
}

export function indicesOf(bodies: Bodies, ids: Iterable<number>): number[] {
  const out: number[] = []
  for (const id of ids) {
    const i = bodies.indexOf(id)
    if (i >= 0) {
      out.push(i)
    }
  }
  return out
}

export function refreshCentre(bodies: Bodies, halo: Halo, centre: Centre, smooth: boolean): void {
  if (smooth) {
    return
  }
  const c = centreOf(bodies, indicesOf(bodies, halo.members))
  if (c.total > 0) {
    centre.x = c.cx
    centre.y = c.cy
    centre.vx = c.mvx
    centre.vy = c.mvy
  }
}
