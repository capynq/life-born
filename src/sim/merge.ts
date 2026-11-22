import { type Bodies, type Kind, radiusFor } from './bodies'

export function mergeInto(b: Bodies, keep: number, absorb: number): void {
  const mk = b.mass[keep]
  const ma = b.mass[absorb]
  const total = mk + ma
  const wk = total > 0 ? mk / total : 0.5
  const wa = 1 - wk
  b.vx[keep] = wk * b.vx[keep] + wa * b.vx[absorb]
  b.vy[keep] = wk * b.vy[keep] + wa * b.vy[absorb]
  b.x[keep] = wk * b.x[keep] + wa * b.x[absorb]
  b.y[keep] = wk * b.y[keep] + wa * b.y[absorb]
  b.mass[keep] = total
  b.radius[keep] = radiusFor(b.kind[keep] as Kind, total)
  b.metal[keep] += b.metal[absorb]
}

/* Damps only the approach speed along the line of centres (j - i): momentum and angular momentum are kept, and rotation and shear are left alone. */
export function dampAlongLine(b: Bodies, i: number, j: number, fraction: number): void {
  const total = b.mass[i] + b.mass[j]
  const rx = b.x[j] - b.x[i]
  const ry = b.y[j] - b.y[i]
  const r2 = rx * rx + ry * ry
  if (!(total > 0) || r2 === 0) {
    return
  }
  const s = ((b.vx[j] - b.vx[i]) * rx + (b.vy[j] - b.vy[i]) * ry) / r2
  if (s >= 0) {
    return
  }
  const toI = (fraction * b.mass[j]) / total
  const toJ = (fraction * b.mass[i]) / total
  b.vx[i] += toI * s * rx
  b.vy[i] += toI * s * ry
  b.vx[j] -= toJ * s * rx
  b.vy[j] -= toJ * s * ry
}

export function dampRelativeVelocity(b: Bodies, i: number, j: number, fraction: number): void {
  const mi = b.mass[i]
  const mj = b.mass[j]
  const total = mi + mj
  if (total <= 0) {
    return
  }
  const ux = b.vx[j] - b.vx[i]
  const uy = b.vy[j] - b.vy[i]
  const toI = (fraction * mj) / total
  const toJ = (fraction * mi) / total
  b.vx[i] += toI * ux
  b.vy[i] += toI * uy
  b.vx[j] -= toJ * ux
  b.vy[j] -= toJ * uy
}
