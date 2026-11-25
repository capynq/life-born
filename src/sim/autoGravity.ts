import { BarnesHutGravity, type PeriodicBox } from './barnesHut'
import { DEFAULT_THETA } from './barnesHutTypes'
import type { Bodies } from './bodies'
import { DirectGravity, dueDirect, type GravitySolver } from './gravity'
import { GravityPool, canUseGravityPool } from './gravityPool'

export const TREE_THRESHOLD = 450

export interface AutoGravityOptions {
  threads?: number
  spin?: number
  parallelMinMassive?: number
}

function massiveCount(b: Bodies): number {
  let n = 0
  for (let i = 0; i < b.count; i++) {
    if (b.mass[i] > 0) {
      n++
    }
  }
  return n
}

export class AutoGravity implements GravitySolver {
  lastMode: 'direct' | 'tree' = 'direct'
  private readonly threshold: number
  private readonly direct = new DirectGravity()
  private readonly tree: BarnesHutGravity
  private pool: GravityPool | null = null

  constructor(threshold = TREE_THRESHOLD, theta = DEFAULT_THETA, options: AutoGravityOptions = {}) {
    this.threshold = threshold
    const threads = options.threads ?? 0
    const shared = threads > 0 && canUseGravityPool()
    this.tree = new BarnesHutGravity(theta, { shared, parallelMinMassive: options.parallelMinMassive })
    if (shared) {
      this.pool = GravityPool.start(this.tree.sharedView(), threads, options.spin)
      this.tree.attachPool(this.pool)
    }
  }

  get periodic(): PeriodicBox {
    return this.tree.periodic
  }

  get helperCount(): number {
    return this.pool === null ? 0 : this.pool.helperCount
  }

  get poolReady(): boolean {
    return this.pool !== null && this.pool.ready
  }

  get pooledEvaluations(): number {
    return this.pool === null ? 0 : this.pool.pooledEvaluations
  }

  get kindSoftening(): Float64Array | null {
    return this.tree.kindSoftening
  }

  useKindSoftening(eps2ByKind: Float64Array | null): void {
    this.direct.useKindSoftening(eps2ByKind)
    this.tree.useKindSoftening(eps2ByKind)
  }

  dispose(): void {
    this.tree.attachPool(null)
    this.pool?.close()
    this.pool = null
  }

  computeDue(b: Bodies, G: number, softening: number, mask: Uint8Array, ax: Float64Array, ay: Float64Array): void {
    if (massiveCount(b) < this.threshold) {
      this.lastMode = 'direct'
      dueDirect(b, G, softening, mask, ax, ay, this.tree.kindSoftening)
    } else {
      this.lastMode = 'tree'
      this.tree.computeDue(b, G, softening, mask, ax, ay)
    }
  }

  compute(b: Bodies, G: number, softening: number): void {
    if (massiveCount(b) < this.threshold) {
      this.lastMode = 'direct'
      this.direct.compute(b, G, softening)
    } else {
      this.lastMode = 'tree'
      this.tree.compute(b, G, softening)
    }
  }
}
