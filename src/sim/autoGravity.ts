import { BarnesHutGravity } from './barnesHut'
import type { Bodies } from './bodies'
import { DirectGravity, type GravitySolver } from './gravity'

export const TREE_THRESHOLD = 450

export class AutoGravity implements GravitySolver {
  lastMode: 'direct' | 'tree' = 'direct'
  private readonly threshold: number
  private readonly direct = new DirectGravity()
  private readonly tree: BarnesHutGravity

  constructor(threshold = TREE_THRESHOLD, theta = 1.3) {
    this.threshold = threshold
    this.tree = new BarnesHutGravity(theta)
  }

  compute(b: Bodies, G: number, softening: number): void {
    if (b.count < this.threshold) {
      this.lastMode = 'direct'
      this.direct.compute(b, G, softening)
    } else {
      this.lastMode = 'tree'
      this.tree.compute(b, G, softening)
    }
  }
}
