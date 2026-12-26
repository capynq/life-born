import { clamp, hash, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Cell, Here } from '../here'
import { LASTS, SOAK } from '../land.constants'

/* Where water was poured on dry ground, and whether it was alive. */
export interface Soak extends Cell {
  age: number
  green: boolean
}

const { r: WIDE, flat, runs, dark, ink, gleam, sprouts, each, stem, leaf } = SOAK

/* A stem and two leaves, `f` of them up. */
function paintSprout(p: Screen, x: number, y: number, f: number, a: number): void {
  const high = 1 + f * 4
  p.spread(x - 3, y - 7, x + 3, y + 1, a, (X, Y): RGB | null => {
    const [i, j] = [X - x, y - Y]
    if (Math.abs(i) < 0.55 && j >= 0 && j < high) {
      return stem
    }
    return f > 0.5 && Math.abs(Math.abs(i) - 1.5) < 1 && Math.abs(j - high - (Math.abs(i) - 1.5) * 0.6) < 0.8 ? leaf : null
  })
}

/* A dark patch runs out over the ground and dries from its rim; in living water small green comes up. */
export function paintSoak(p: Screen, here: Here, { col, row, age, green }: Soak): void {
  const x = Math.round(here.x(col))
  const y = Math.round(here.y(row, col))
  const f = age / LASTS.soak
  const r = WIDE * smooth(0, runs, age) * (1 - 0.45 * f)
  const a = clamp((1 - f) * 2)
  const edge = (X: number, Y: number): number => {
    const turn = Math.atan2((Y - y) / flat, X - x)
    return Math.hypot(X - x, (Y - y) / flat) / (r * (1 + 0.16 * Math.sin(turn * 3 + col) + 0.1 * Math.sin(turn * 5 + row)))
  }
  p.spread(x - r * 1.3, y - r, x + r * 1.3, y + r, a * dark, (X, Y, grain) => (edge(X, Y) + grain * 0.25 < 1 ? ink : null))
  const wet = 1 - smooth(0, LASTS.soak * 0.3, age)
  p.spread(x - r, y - r, x + r, y + r, a * wet * 0.7, (X, Y) => (edge(X, Y) < 0.8 && hash(Math.floor((X - x) / 3) + 40, Math.floor(Y - y) + 60) > 0.78 ? gleam : null))
  if (green) {
    sprouts.forEach(([i, j], k) => {
      const up = smooth(0, 0.7, age - runs - k * each)
      if (up > 0) {
        paintSprout(p, x + i, y + j, up, clamp((1 - f) * 5))
      }
    })
  }
}
