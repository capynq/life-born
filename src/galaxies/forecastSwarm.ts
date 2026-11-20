import { wrapDelta } from '../sim/period'
import { frictionKick, frictionRate } from '../features/halos/model'
import type { ForecastBody } from './forecastTypes'

/* Comoving at the frame's scale: q = x a0 / a(t), so q' = u a0 / a and the box keeps the frame's period; u' = -H u + g, as the integrator kicks peculiar velocities. */
export class Swarm {
  readonly qx: Float64Array
  readonly qy: Float64Array
  readonly ux: Float64Array
  readonly uy: Float64Array
  readonly ax: Float64Array
  readonly ay: Float64Array
  readonly m: Float64Array
  readonly rt: Float64Array
  readonly r50: Float64Array
  readonly alive: Uint8Array
  readonly groups: number[][]

  constructor(bodies: readonly ForecastBody[]) {
    const n = bodies.length
    this.qx = new Float64Array(n)
    this.qy = new Float64Array(n)
    this.ux = new Float64Array(n)
    this.uy = new Float64Array(n)
    this.ax = new Float64Array(n)
    this.ay = new Float64Array(n)
    this.m = new Float64Array(n)
    this.rt = new Float64Array(n)
    this.r50 = new Float64Array(n)
    this.alive = new Uint8Array(n).fill(1)
    this.groups = []
    bodies.forEach((b, i) => {
      this.qx[i] = b.x
      this.qy[i] = b.y
      this.ux[i] = b.vx
      this.uy[i] = b.vy
      this.m[i] = Math.max(b.mass, 0)
      this.rt[i] = Math.max(b.rt, 0)
      this.r50[i] = Math.max(b.r50, 0)
      this.groups.push([i])
    })
  }
}

export function delta(d: number, period: number): number {
  return period > 0 ? wrapDelta(d, period) : d
}

export class Work {
  readonly startX: Float64Array
  readonly startY: Float64Array
  readonly nearI: Int32Array
  readonly nearJ: Int32Array
  readonly meetI: Int32Array
  readonly meetJ: Int32Array
  readonly meetF: Float64Array
  near = 0
  meetings = 0

  constructor(n: number) {
    const pairs = Math.max(1, (n * (n - 1)) / 2)
    this.startX = new Float64Array(n)
    this.startY = new Float64Array(n)
    this.nearI = new Int32Array(pairs)
    this.nearJ = new Int32Array(pairs)
    this.meetI = new Int32Array(pairs)
    this.meetJ = new Int32Array(pairs)
    this.meetF = new Float64Array(pairs)
  }
}

const kick = new Float64Array(2)

export function drag(s: Swarm, w: Work, knob: number, stretch: number, period: number, G: number, dt: number): void {
  if (!(knob > 0)) {
    return
  }
  for (let k = 0; k < w.near; k++) {
    const i = w.nearI[k]
    const j = w.nearJ[k]
    const heavy = s.m[i] > s.m[j] || (s.m[i] === s.m[j] && i < j) ? i : j
    const light = heavy === i ? j : i
    const rt = s.rt[heavy]
    if (!(rt > 0) || !(s.m[light] > 0)) {
      continue
    }
    const dx = delta(s.qx[light] - s.qx[heavy], period) * stretch
    const dy = delta(s.qy[light] - s.qy[heavy], period) * stretch
    const d = Math.sqrt(dx * dx + dy * dy)
    if (!(d < rt)) {
      continue
    }
    const vx = s.ux[light] - s.ux[heavy]
    const vy = s.uy[light] - s.uy[heavy]
    const rate = frictionRate(knob, s.m[light], s.m[heavy], rt, d, vx * vx + vy * vy, G)
    if (!(rate > 0)) {
      continue
    }
    frictionKick(kick, vx, vy, rate, dt)
    const share = s.m[light] / s.m[heavy]
    s.ux[light] += kick[0]
    s.uy[light] += kick[1]
    s.ux[heavy] -= share * kick[0]
    s.uy[heavy] -= share * kick[1]
  }
}

export function join(s: Swarm, i: number, j: number, period: number): void {
  const mi = s.m[i]
  const mj = s.m[j]
  const total = mi + mj
  const wj = total > 0 ? mj / total : 0.5
  s.qx[i] += wj * delta(s.qx[j] - s.qx[i], period)
  s.qy[i] += wj * delta(s.qy[j] - s.qy[i], period)
  s.ux[i] += wj * (s.ux[j] - s.ux[i])
  s.uy[i] += wj * (s.uy[j] - s.uy[i])
  s.m[i] = total
  s.rt[i] = Math.hypot(s.rt[i], s.rt[j])
  s.r50[i] = Math.hypot(s.r50[i], s.r50[j])
  s.alive[j] = 0
  for (const k of s.groups[j]) {
    s.groups[i].push(k)
  }
  s.groups[j] = []
}
