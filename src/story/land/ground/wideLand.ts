import { Landform, MID_X, MID_Y } from '../../../render/closer/land/landform'
import type { Grain } from '../../../render/closer/land/round'
import { hash } from '../../base/math'
import { GIRTH } from '../edge/edge.constants'
import { FORE, HIGHER, SEAM, WIDER } from './ground.constants'

const ROUND_Y = GIRTH.row / FORE

const backX = (x: number): number => MID_X + (x - MID_X) / WIDER
const backY = (y: number): number => MID_Y + (y - MID_Y) / WIDER

/* Before the round of the world is full, its grain passes over, cell by cell, into how it began. */
function rounded(at: number, all: number, other: number, far: number): number {
  if (at >= 0 && at <= all - SEAM) {
    return at
  }
  const on = at - Math.floor(at / all) * all
  const left = all - on
  return left < SEAM && hash(Math.round(on), Math.round(other - Math.floor(other / far) * far) + all) * SEAM > left ? -left : on
}

const WORLD_GRAIN: Grain = {
  x: (x, y) => rounded(x, GIRTH.col, y, ROUND_Y),
  y: (x, y) => rounded(y, ROUND_Y, x, GIRTH.col),
}

/* The game's own land about a place, larger: for boots and not for streets. */
export class WideLand extends Landform {
  override readonly grain = WORLD_GRAIN

  /* What grows on the dry cell of the world's map that is nearest to a place. */
  homeAt(x: number, y: number): number {
    const { cols, rows, around: { biome, water } } = this
    const [u, v] = this.cellAt(backX(x), backY(y))
    let best = -1
    let near = Infinity
    for (let j = Math.max(0, Math.round(v) - 1); j <= Math.min(rows - 1, Math.round(v) + 1); j++) {
      for (let i = Math.max(0, Math.round(u) - 1); i <= Math.min(cols - 1, Math.round(u) + 1); i++) {
        const off = Math.hypot(i - u, j - v)
        if (off < near && water[j * cols + i] === 0) {
          near = off
          best = biome[j * cols + i]
        }
      }
    }
    return best
  }

  override water(x: number, y: number): number {
    const u = this.grain.x(x, y)
    const v = this.grain.y(x, y)
    return super.water(backX(x), backY(y), backX(u), backY(v)) + 0.03 * (this.noise.at(u / 4, v / 4) - 0.5)
  }

  override river(x: number, y: number): number {
    return super.river(backX(x), backY(y)) * WIDER
  }

  override height(x: number, y: number): number {
    return super.height(backX(x), backY(y)) * HIGHER
  }

  override wood(x: number, y: number): number {
    return super.wood(backX(x), backY(y))
  }

  override sandy(x: number, y: number): number {
    return super.sandy(backX(x), backY(y))
  }

  override cold(x: number, y: number): number {
    return super.cold(backX(x), backY(y))
  }
}
