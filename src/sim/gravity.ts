import type { Bodies } from './bodies'

export interface GravitySolver {
  compute(b: Bodies, G: number, softening: number): void
  computeDue?(b: Bodies, G: number, softening: number, mask: Uint8Array, ax: Float64Array, ay: Float64Array): void
  useKindSoftening?(eps2ByKind: Float64Array | null): void
  readonly kindSoftening?: Float64Array | null
}

function pairEps2(b: Bodies, table: Float64Array, out: Float64Array): Float64Array {
  const n = b.count
  const e = out.length >= n ? out : new Float64Array(Math.max(n, b.capacity))
  const kind = b.kind
  for (let i = 0; i < n; i++) {
    e[i] = table[kind[i]]
  }
  return e
}

export class DirectGravity implements GravitySolver {
  private table: Float64Array | null = null
  private eps: Float64Array = new Float64Array(0)

  get kindSoftening(): Float64Array | null {
    return this.table
  }

  useKindSoftening(eps2ByKind: Float64Array | null): void {
    this.table = eps2ByKind
  }

  compute(b: Bodies, G: number, softening: number): void {
    if (this.table !== null) {
      this.eps = pairEps2(b, this.table, this.eps)
      directMixed(b, G, this.eps)
      return
    }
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

  computeDue(b: Bodies, G: number, softening: number, mask: Uint8Array, ax: Float64Array, ay: Float64Array): void {
    dueDirect(b, G, softening, mask, ax, ay, this.table)
  }
}

function directMixed(b: Bodies, G: number, e: Float64Array): void {
  const n = b.count
  const { x, y, ax, ay, mass } = b
  ax.fill(0, 0, n)
  ay.fill(0, 0, n)
  for (let i = 0; i < n; i++) {
    const xi = x[i]
    const yi = y[i]
    const mi = mass[i]
    const ei = e[i]
    let axi = 0
    let ayi = 0
    for (let j = i + 1; j < n; j++) {
      const dx = x[j] - xi
      const dy = y[j] - yi
      const ej = e[j]
      const r2 = dx * dx + dy * dy + Math.max(ej, ei)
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

export function dueDirect(b: Bodies, G: number, softening: number, mask: Uint8Array, ax: Float64Array, ay: Float64Array, table: Float64Array | null = null): void {
  if (table !== null) {
    dueDirectMixed(b, G, table, mask, ax, ay)
    return
  }
  const n = b.count
  const x = b.x
  const y = b.y
  const mass = b.mass
  const eps2 = softening * softening
  for (let i = 0; i < n; i++) {
    if (mask[i] === 0) {
      continue
    }
    const xi = x[i]
    const yi = y[i]
    let axi = 0
    let ayi = 0
    for (let j = 0; j < n; j++) {
      if (j === i) {
        continue
      }
      const dx = x[j] - xi
      const dy = y[j] - yi
      const r2 = dx * dx + dy * dy + eps2
      const f = (G * mass[j]) / (r2 * Math.sqrt(r2))
      axi += f * dx
      ayi += f * dy
    }
    ax[i] = axi
    ay[i] = ayi
  }
}

function dueDirectMixed(b: Bodies, G: number, table: Float64Array, mask: Uint8Array, ax: Float64Array, ay: Float64Array): void {
  const n = b.count
  const { x, y, mass, kind } = b
  for (let i = 0; i < n; i++) {
    if (mask[i] === 0) {
      continue
    }
    const xi = x[i]
    const yi = y[i]
    const ei = table[kind[i]]
    let axi = 0
    let ayi = 0
    for (let j = 0; j < n; j++) {
      if (j === i) {
        continue
      }
      const dx = x[j] - xi
      const dy = y[j] - yi
      const ej = table[kind[j]]
      const r2 = dx * dx + dy * dy + Math.max(ej, ei)
      const f = (G * mass[j]) / (r2 * Math.sqrt(r2))
      axi += f * dx
      ayi += f * dy
    }
    ax[i] = axi
    ay[i] = ayi
  }
}

export function potentialEnergy(b: Bodies, G: number, softening: number, table: Float64Array | null = null): number {
  if (table !== null) {
    return potentialMixed(b, G, table)
  }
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

function potentialMixed(b: Bodies, G: number, table: Float64Array): number {
  const n = b.count
  const { x, y, mass, kind } = b
  let u = 0
  for (let i = 0; i < n; i++) {
    const ei = table[kind[i]]
    for (let j = i + 1; j < n; j++) {
      const dx = x[j] - x[i]
      const dy = y[j] - y[i]
      const ej = table[kind[j]]
      u -= (G * mass[i] * mass[j]) / Math.sqrt(dx * dx + dy * dy + Math.max(ej, ei))
    }
  }
  return u
}
