import { hash, TAU } from '../../base/math'
import type { Puffs } from '../../land/craft/puffs'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import { STEAM, STEAMS } from '../river.constants'

interface Hot extends Cell {
  left: number
  /* How wide it smokes, and how many clouds a second it gives. */
  r: number
  most: number
}

/* What was heated and is wet goes on smoking until it is cold. */
export class Steam {
  private readonly hot: Hot[] = []
  private due = 0
  private n = 0

  constructor(private readonly here: Here, private readonly puffs: Puffs) {}

  clear(): void {
    this.hot.length = 0
  }

  /* A place is hot now; one that is so already stays so for longer. */
  heat({ col, row }: Cell, r: number, most: number): void {
    const same = this.hot.find((k) => Math.hypot(k.col - col, (k.row - row) / FORE) < STEAMS.apart)
    if (same !== undefined) {
      same.left = STEAMS.lasts
      same.r = Math.max(same.r, r)
      same.most = Math.max(same.most, most)
      return
    }
    this.hot.push({ col, row, left: STEAMS.lasts, r, most })
    if (this.hot.length > STEAMS.most) {
      this.hot.shift()
    }
  }

  step(dt: number): void {
    const { hot } = this
    for (const k of hot) {
      k.left -= dt
    }
    while (hot.length > 0 && hot[0].left <= 0) {
      hot.shift()
    }
    const all = hot.reduce((sum, k) => sum + this.worth(k), 0)
    for (this.due += all * dt; this.due >= 1; this.due--) {
      let at = hash(this.n, 95) * all
      const k = hot.find((q) => (at -= this.worth(q)) <= 0) ?? hot[hot.length - 1]
      this.cloud(k)
    }
  }

  private worth({ left, most }: Hot): number {
    return Math.max(0, left / STEAMS.lasts) * most
  }

  private cloud({ col, row, r, left }: Hot): void {
    const k = this.n++
    const a = hash(k, 83) * TAU
    const q = Math.sqrt(hash(k, 84)) * r
    const warm = left / STEAMS.lasts
    this.puffs.add({ x: col + Math.cos(a) * q, y: row + Math.sin(a) * q * FORE, z: 1, vx: 5 + Math.cos(a) * 5, vy: Math.sin(a) * 3, vz: 13 + 15 * hash(k, 85), life: 1.5 + 1.5 * hash(k, 86), r: 1.6, grow: 6 + 6 * warm, c: STEAM, a: 0.24 + 0.24 * warm, on: this.here.height(col, row) })
  }
}
