import type { Screen } from '../../base/screen'
import type { Ground, Tree } from '../../land/ground/ground'
import type { Cell, Here } from '../../land/here'
import { apart } from '../../village/lay/lie'
import { GUST } from '../danger.constants'

interface Blast {
  at: Cell
  age: number
  power: number
}

const HALF = 10
const kept = new Uint32Array(HALF * 2 + 1)

/* A blast that goes over the land: trees bend from it one after the other, and swing back. */
export class Gusts {
  private list: Blast[] = []

  add(at: Cell, power: number): void {
    this.list.push({ at: { col: at.col, row: at.row }, age: 0, power })
  }

  clear(): void {
    this.list = []
  }

  step(dt: number): void {
    for (const k of this.list) {
      k.age += dt
    }
    this.list = this.list.filter((k) => k.age < GUST.s)
  }

  paint(p: Screen, here: Here): void {
    const g = here.ground
    if (g === null || this.list.length === 0) {
      return
    }
    for (const tree of g.trees) {
      const x = here.x(tree.col)
      const y = here.y(tree.row, tree.col)
      if (x > -HALF && y > -4 && x < p.w + HALF && y < p.h + tree.high) {
        const bend = this.list.reduce((all, k) => all + bendOf(k, tree), 0)
        if (Math.abs(bend) >= 0.6) {
          bow(p, g, tree, Math.round(x), Math.round(y), bend)
        }
      }
    }
  }
}

function bendOf({ at, age, power }: Blast, tree: Tree): number {
  const d = apart(at, tree)
  const s = age - d / GUST.pace
  if (d > GUST.reach || s < 0) {
    return 0
  }
  return Math.sign(tree.col - at.col || 1) * GUST.bends * power * (1 - d / GUST.reach) * Math.exp(-s * GUST.fades) * Math.cos(s * GUST.sways) * Math.min(1, s * 14)
}

/* Row by row its crown is laid aside, the more the higher. */
function bow(p: Screen, g: Ground, tree: Tree, x: number, y: number, bend: number): void {
  const { w, h, px32 } = p
  const c0 = Math.round(tree.col) - x
  const r0 = Math.round(tree.row - (g.floor[Math.round(tree.row) * g.w + Math.round(tree.col)] ?? 0)) - y
  const tall = tree.high + 4
  for (let k = 3; k <= tall; k++) {
    const off = Math.round(bend * Math.min(1, k / tree.high) ** 1.5)
    const j = y - k
    const row = j + r0
    if (off === 0 || j < 0 || j >= h || row < 0 || row >= g.h) {
      continue
    }
    for (let i = -HALF; i <= HALF; i++) {
      const c = x + i + c0
      const o = c < 0 || c >= g.w || x + i < 0 || x + i >= w ? -1 : g.cell[row * g.w + c]
      kept[i + HALF] = o >= 0 && g.top[o] - g.floor[o] > 1 && Math.abs(Math.floor(o / g.w) - tree.row) < 5 ? px32[j * w + x + i] : 0
    }
    for (let i = -HALF; i <= HALF; i++) {
      const to = x + i + off
      if (kept[i + HALF] !== 0 && to >= 0 && to < w) {
        px32[j * w + to] = kept[i + HALF]
      }
    }
  }
}
