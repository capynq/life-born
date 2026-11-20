import { GAME_SIM } from '../../src/config'
import type { Region } from '../../src/engine/region'
import type { ForceField } from '../../src/engine/systems'
import { type Bodies, Kind, radiusFor } from '../../src/sim/bodies'
import { type Halo } from '../../src/sim/fof'
import { Rng } from '../../src/sim/rng'
import { centreOf, halfMassRadius } from '../discSpin'
import { PROBE_PAIRS, DISPERSION, TOOMRE_SEED, TOOMRE_Q, SOFTENING, type PruneRule } from './config'
import { type MassAt } from './types'
import { circularSpeed, indicesOf } from './field'
import { median } from './measure'

export const PROBE_SOLVER_MASS = 1e-9

export function grainField(members: { x: number; y: number; m: number }[], eps: number): ForceField {
  const eps2 = eps * eps
  return {
    id: 'probe.grain',
    apply(region: Region): void {
      const { bodies, config } = region
      for (let i = 0; i < bodies.count; i++) {
        let ax = 0
        let ay = 0
        for (const s of members) {
          const dx = s.x - bodies.x[i]
          const dy = s.y - bodies.y[i]
          const f = (config.G * s.m) / Math.pow(dx * dx + dy * dy + eps2, 1.5)
          ax += f * dx
          ay += f * dy
        }
        bodies.ax[i] += ax
        bodies.ay[i] += ay
      }
    },
  }
}

export function probeSelfField(ids: number[], mass: number, eps: number): ForceField {
  const eps2 = eps * eps
  return {
    id: 'probe.selfSoft',
    apply(region: Region): void {
      const { bodies, config } = region
      const alive = indicesOf(bodies, ids)
      for (const i of alive) {
        let ax = 0
        let ay = 0
        for (const j of alive) {
          if (j !== i) {
            const dx = bodies.x[j] - bodies.x[i]
            const dy = bodies.y[j] - bodies.y[i]
            const f = (config.G * mass) / Math.pow(dx * dx + dy * dy + eps2, 1.5)
            ax += f * dx
            ay += f * dy
          }
        }
        bodies.ax[i] += ax
        bodies.ay[i] += ay
      }
    },
  }
}

export function hostStats(bodies: Bodies, halo: Halo, cx: number, cy: number): { hostRHalf: number; hostDrift: number } {
  const idx = indicesOf(bodies, halo.members)
  if (idx.length === 0) {
    return { hostRHalf: NaN, hostDrift: NaN }
  }
  const c = centreOf(bodies, idx)
  return { hostRHalf: halfMassRadius(bodies, idx), hostDrift: Math.hypot(c.cx - cx, c.cy - cy) }
}

export function pruneByRules(region: Region, rules: PruneRule[], halo: Halo, cx: number, cy: number, r90: number): number {
  const { bodies } = region
  const members = new Set(halo.members)
  const doomed: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    const kind = bodies.kind[i]
    const id = bodies.id[i]
    const dist = Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy)
    for (const r of rules) {
      if (!r.kinds.includes(kind)) {
        continue
      }
      if (r.exceptHalo && members.has(id)) {
        continue
      }
      if (dist >= r.inner * r90 && dist < r.outer * r90) {
        doomed.push(id)
        break
      }
    }
  }
  for (const id of doomed) {
    region.removeBody(bodies.indexOf(id))
  }
  return doomed.length
}

export function addProbes(region: Region, halo: Halo, rd: number, centre: { cx: number; cy: number }, massAt: MassAt, hv: { vx: number; vy: number }, mass: number, rng: Rng): number[] {
  const rMax = 2 * halo.radius90
  const radius = radiusFor(Kind.Star, mass)
  const ids: number[] = []
  for (let p = 0; p < PROBE_PAIRS; p++) {
    const u1 = Math.max(rng.next(), 1e-12)
    const u2 = Math.max(rng.next(), 1e-12)
    const r = Math.min(rMax, Math.max(SOFTENING, -rd * Math.log(u1 * u2)))
    const theta = 2 * Math.PI * rng.next()
    const vc = circularSpeed(massAt, r)
    for (const offset of [0, Math.PI]) {
      const a = theta + offset
      const c = Math.cos(a)
      const s = Math.sin(a)
      const vx = hv.vx - s * vc + DISPERSION * vc * rng.gaussian()
      const vy = hv.vy + c * vc + DISPERSION * vc * rng.gaussian()
      ids.push(
        region.addBody({
          kind: Kind.Star,
          x: centre.cx + r * c,
          y: centre.cy + r * s,
          vx,
          vy,
          mass,
          radius,
        }),
      )
    }
  }
  return ids
}

export function setCircularSpeeds(region: Region, ids: number[], cx: number, cy: number, massAt: MassAt): void {
  const { bodies } = region
  for (const id of ids) {
    const i = bodies.indexOf(id)
    const rx = bodies.x[i] - cx
    const ry = bodies.y[i] - cy
    const r = Math.hypot(rx, ry)
    const ux = -ry / r
    const uy = rx / r
    const aIn = -(bodies.ax[i] * rx + bodies.ay[i] * ry) / r
    const delta = Math.sqrt(Math.max(0, r * aIn)) - circularSpeed(massAt, r)
    bodies.vx[i] += delta * ux
    bodies.vy[i] += delta * uy
  }
}

function toomreDispersion(massAt: MassAt, r: number, rd: number, mtot: number): { sigR: number; sigPhi: number } {
  const h = 0.01 * r
  const v = circularSpeed(massAt, r)
  const dv = (circularSpeed(massAt, r + h) - circularSpeed(massAt, r - h)) / (2 * h)
  const kappa = Math.sqrt(Math.max(1e-12, (2 * v / r) * (v / r + dv)))
  const surface = (mtot / (2 * Math.PI * rd * rd)) * Math.exp(-r / rd)
  const sigR = (TOOMRE_Q * 3.36 * GAME_SIM.G * surface) / kappa
  const omega = v / r
  return { sigR, sigPhi: (sigR * kappa) / (2 * omega) }
}

export function setToomreVelocities(region: Region, ids: number[], hv: { vx: number; vy: number }, cx: number, cy: number, massAt: MassAt, rd: number, mtot: number): void {
  const { bodies } = region
  const rng = new Rng(TOOMRE_SEED)
  for (let p = 0; p < ids.length; p += 2) {
    const i = bodies.indexOf(ids[p])
    const rx = bodies.x[i] - cx
    const ry = bodies.y[i] - cy
    const r = Math.hypot(rx, ry)
    const rhx = rx / r
    const rhy = ry / r
    const ux = -ry / r
    const uy = rx / r
    const aIn = -(bodies.ax[i] * rhx + bodies.ay[i] * rhy)
    const { sigR, sigPhi } = toomreDispersion(massAt, r, rd, mtot)
    const drift = sigR * sigR * (2 * r / rd - 0.5)
    const vt = Math.sqrt(Math.max(0, r * aIn - drift))
    const vr = sigR * rng.gaussian()
    const vtRes = sigPhi * rng.gaussian()
    const relX = vr * rhx + (vt + vtRes) * ux
    const relY = vr * rhy + (vt + vtRes) * uy
    bodies.vx[i] = hv.vx + relX
    bodies.vy[i] = hv.vy + relY
    const j = bodies.indexOf(ids[p + 1])
    bodies.vx[j] = hv.vx - relX
    bodies.vy[j] = hv.vy - relY
  }
}

export function launchBalance(region: Region, ids: number[], cx: number, cy: number, massAt: MassAt): number {
  const { bodies } = region
  const ratios: number[] = []
  for (const id of ids) {
    const i = bodies.indexOf(id)
    const rx = bodies.x[i] - cx
    const ry = bodies.y[i] - cy
    const r = Math.hypot(rx, ry)
    const aIn = -(bodies.ax[i] * rx + bodies.ay[i] * ry) / r
    ratios.push(aIn / (circularSpeed(massAt, r) ** 2 / r))
  }
  return median(ratios)
}
