import { jetEmissivity } from '../../src/render/closeHoleJet'

/* Offline reference for the hole close-up: one Schwarzschild null geodesic per ray, integrated in 3D Cartesian form,
   x'' = -3 h^2 x / r^5 (G = c = M = 1, h = |x cross x'|), which traces the exact orbit u'' + u = 3u^2. Rays start
   parallel at r = START on the observer side and run backward until they hit the opaque disc, fall in, or escape.
   Nothing here reads the game's photon table: crossings come from the 3D state, L_z from (x cross v) at the hit. */

export interface RefView {
  incl: number
  rIn: number
  rOut: number
  jet: JetShape | null
}

export interface JetShape {
  z0: number
  zMax: number
  w0: number
  slope: number
}

export interface RefRay {
  order: number
  r: number
  azimuth: number
  lz: number
  captured: boolean
  deflection: number
  jetFront: number
  jetBack: number
}

const START = 1e4
const STEP_FRAC = 0.01
const JET_STEP = 0.2
const JET_ZONE = 70
const HORIZON = 2.0005
const MAX_STEPS = 400000

export function blankRay(): RefRay {
  return { order: -1, r: 0, azimuth: 0, lz: 0, captured: false, deflection: 0, jetFront: 0, jetBack: 0 }
}

function jetAt(j: JetShape, x: number, y: number, z: number): number {
  const az = Math.abs(z)
  if (az < j.z0 || az > j.zMax) {
    return 0
  }
  const w = j.w0 + j.slope * az
  return x * x + y * y <= w * w ? jetEmissivity(az) / w : 0
}

function force(k: number, x: number, y: number, z: number): number {
  const r2 = x * x + y * y + z * z
  return -k / (r2 * r2 * Math.sqrt(r2))
}

function unwrapNear(angle: number, ref: number): number {
  let a = angle
  while (a - ref > Math.PI) {
    a -= 2 * Math.PI
  }
  while (ref - a > Math.PI) {
    a += 2 * Math.PI
  }
  return a
}

export function traceRef(view: RefView, a: number, beta: number, out: RefRay): RefRay {
  const ci = Math.cos(view.incl)
  const si = Math.sin(view.incl)
  const ox = 0
  const oy = -si
  const oz = ci
  const b = Math.hypot(a, beta)
  const ex = b > 0 ? a / b : 1
  const ey = b > 0 ? (beta * ci) / b : 0
  const ez = b > 0 ? (beta * si) / b : 0
  let x = START * ox + a
  let y = START * oy + beta * ci
  let z = START * oz + beta * si
  let vx = -ox
  let vy = -oy
  let vz = -oz
  const lx0 = y * vz - z * vy
  const ly0 = z * vx - x * vz
  const lz0 = x * vy - y * vx
  const h2 = lx0 * lx0 + ly0 * ly0 + lz0 * lz0
  const k = 3 * h2
  out.order = -1
  out.captured = false
  out.deflection = 0
  out.jetFront = 0
  out.jetBack = 0
  let crossings = 0
  let phiPos = Math.atan2(x * ex + y * ey + z * ez, x * ox + y * oy + z * oz)
  for (let step = 0; step < MAX_STEPS; step++) {
    const r = Math.sqrt(x * x + y * y + z * z)
    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz)
    let dt = (STEP_FRAC * r) / speed
    if (view.jet !== null && r < JET_ZONE) {
      dt = Math.min(dt, JET_STEP / speed)
    }
    const f1 = force(k, x, y, z)
    const a1x = f1 * x
    const a1y = f1 * y
    const a1z = f1 * z
    const x2 = x + 0.5 * dt * vx
    const y2 = y + 0.5 * dt * vy
    const z2 = z + 0.5 * dt * vz
    const v2x = vx + 0.5 * dt * a1x
    const v2y = vy + 0.5 * dt * a1y
    const v2z = vz + 0.5 * dt * a1z
    const f2 = force(k, x2, y2, z2)
    const a2x = f2 * x2
    const a2y = f2 * y2
    const a2z = f2 * z2
    const x3 = x + 0.5 * dt * v2x
    const y3 = y + 0.5 * dt * v2y
    const z3 = z + 0.5 * dt * v2z
    const v3x = vx + 0.5 * dt * a2x
    const v3y = vy + 0.5 * dt * a2y
    const v3z = vz + 0.5 * dt * a2z
    const f3 = force(k, x3, y3, z3)
    const a3x = f3 * x3
    const a3y = f3 * y3
    const a3z = f3 * z3
    const x4 = x + dt * v3x
    const y4 = y + dt * v3y
    const z4 = z + dt * v3z
    const v4x = vx + dt * a3x
    const v4y = vy + dt * a3y
    const v4z = vz + dt * a3z
    const f4 = force(k, x4, y4, z4)
    const a4x = f4 * x4
    const a4y = f4 * y4
    const a4z = f4 * z4
    const nx = x + (dt / 6) * (vx + 2 * v2x + 2 * v3x + v4x)
    const ny = y + (dt / 6) * (vy + 2 * v2y + 2 * v3y + v4y)
    const nz = z + (dt / 6) * (vz + 2 * v2z + 2 * v3z + v4z)
    const nvx = vx + (dt / 6) * (a1x + 2 * a2x + 2 * a3x + a4x)
    const nvy = vy + (dt / 6) * (a1y + 2 * a2y + 2 * a3y + a4y)
    const nvz = vz + (dt / 6) * (a1z + 2 * a2z + 2 * a3z + a4z)
    if (view.jet !== null && r < JET_ZONE) {
      const e = jetAt(view.jet, x2, y2, z2) * dt * speed
      if (e > 0) {
        if (z2 > 0) {
          out.jetFront += e
        } else {
          out.jetBack += e
        }
      }
    }
    if ((z > 0 && nz <= 0) || (z < 0 && nz >= 0)) {
      const f = z / (z - nz)
      const cx = x + (nx - x) * f
      const cy = y + (ny - y) * f
      const cvx = vx + (nvx - vx) * f
      const cvy = vy + (nvy - vy) * f
      const rc = Math.hypot(cx, cy)
      if (rc >= view.rIn && rc <= view.rOut) {
        out.order = crossings
        out.r = rc
        out.azimuth = Math.atan2(cy, cx)
        out.lz = -(cx * cvy - cy * cvx)
        return out
      }
      crossings++
    }
    x = nx
    y = ny
    z = nz
    vx = nvx
    vy = nvy
    vz = nvz
    phiPos = unwrapNear(Math.atan2(x * ex + y * ey + z * ez, x * ox + y * oy + z * oz), phiPos)
    const rn = Math.sqrt(x * x + y * y + z * z)
    if (rn < HORIZON) {
      out.captured = true
      return out
    }
    if (rn > START * 1.05 && x * vx + y * vy + z * vz > 0) {
      const thetaV = unwrapNear(Math.atan2(vx * ex + vy * ey + vz * ez, vx * ox + vy * oy + vz * oz), phiPos)
      out.deflection = thetaV - Math.PI
      return out
    }
  }
  out.captured = true
  return out
}

export function refRedshift(r: number, lz: number, sense: number): number {
  const omega = sense / (r * Math.sqrt(r))
  return Math.sqrt(1 - 3 / r) / (1 - omega * lz)
}
