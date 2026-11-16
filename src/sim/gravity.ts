import type { Bodies } from './bodies'

export interface GravitySolver {
  compute(b: Bodies, G: number, softening: number): void
}

export class DirectGravity implements GravitySolver {
  compute(b: Bodies, G: number, softening: number): void {
    const n = b.count
    const x = b.x
    const y = b.y
    const ax = b.ax
    const ay = b.ay
    const mass = b.mass
    const eps2 = softening * softening
    ax.fill(0, 0, n)
    ay.fill(0, 0, n)
    for (let i = 0; i < n; i++) {
      const xi = x[i]
      const yi = y[i]
      const mi = mass[i]
      let axi = 0
      let ayi = 0
      for (let j = i + 1; j < n; j++) {
        const dx = x[j] - xi
        const dy = y[j] - yi
        const r2 = dx * dx + dy * dy + eps2
        const inv = 1 / (r2 * Math.sqrt(r2))
        const fi = G * mass[j] * inv
        const fj = G * mi * inv
        axi += fi * dx
        ayi += fi * dy
        ax[j] -= fj * dx
        ay[j] -= fj * dy
      }
      ax[i] += axi
      ay[i] += ayi
    }
  }
}

export function potentialEnergy(b: Bodies, G: number, softening: number): number {
  const n = b.count
  const x = b.x
  const y = b.y
  const mass = b.mass
  const eps2 = softening * softening
  let u = 0
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = x[j] - x[i]
      const dy = y[j] - y[i]
      u -= (G * mass[i] * mass[j]) / Math.sqrt(dx * dx + dy * dy + eps2)
    }
  }
  return u
}
