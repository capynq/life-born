import { BarnesHutGravity } from './barnesHut'
import type { Bodies } from './bodies'
import { DirectGravity, type GravitySolver } from './gravity'

export const TREE_THRESHOLD = 450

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

  constructor(threshold = TREE_THRESHOLD, theta = 1.3) {
    this.threshold = threshold
    this.tree = new BarnesHutGravity(theta)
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
