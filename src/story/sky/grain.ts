import { hash, smooth, wrap } from '../base/math'
import { GRAIN } from './sky.constants'

/* Value noise that repeats every `cells` lattice steps. */
function noise(x: number, y: number, cells: number, salt: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const fx = smooth(0, 1, x - i)
  const fy = smooth(0, 1, y - j)
  const at = (a: number, b: number): number => hash(wrap(a, cells) + wrap(b, cells) * 613, salt)
  const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fx
  const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx
  return top + (low - top) * fy
}

/* A tile of drawn-out threads, 0 to 1: noise whose ridges stay and whose hollows go dark, pulled along by a slower one. */
class Grain {
  readonly tile = new Float32Array(GRAIN.tile ** 2)
  private made = 0

  /* Some rows more; true once all are there. */
  bake(rows: number): boolean {
    for (let k = 0; k < rows && this.made < GRAIN.tile; k++) {
      this.row(this.made++)
    }
    return this.made >= GRAIN.tile
  }

  private row(j: number): void {
    const n = GRAIN.tile
    const y = j / n
    for (let i = 0; i < n; i++) {
      const x = i / n
      const a = noise(x * 7, y * 7, 7, 1) - 0.5
      const b = noise(x * 7, y * 7, 7, 2) - 0.5
      let sum = 0
      let weight = 0
      for (let o = 0, cells = 9, w = 1; o < 4; o++, cells *= 2, w *= 0.55) {
        const d = noise((x + a * 0.13) * cells, (y + b * 0.13) * cells, cells, 5 + o)
        sum += (1 - Math.abs(d * 2 - 1)) * w
        weight += w
      }
      this.tile[j * n + i] = smooth(0.22, 0.95, sum / weight)
    }
  }
}

const GRAINED = new Grain()

/* Some rows of the tile ahead of its use; true once all are there. */
export function bakeGrain(rows: number): boolean {
  return GRAINED.bake(rows)
}

/* The same tile for all, and only read. */
export function grainTile(): Float32Array {
  GRAINED.bake(GRAIN.tile)
  return GRAINED.tile
}
