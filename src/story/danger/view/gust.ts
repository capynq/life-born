import type { Screen } from '../../base/screen'
import type { Ground, Tree } from '../../land/ground/ground'
import { moved } from '../../land/edge/moved'
import type { Cell, Here } from '../../land/here'
import { NEAREST } from '../../land/near/near.constants'
import { apart } from '../../village/lay/lie'
import { GUST } from '../danger.constants'

interface Blast {
  at: Cell
  age: number
  power: number
}

const HALF = 10
const kept = new Uint32Array((HALF * 2 + 1) * NEAREST.foot)

/* A blast that goes over the land: trees bend from it one after the other, and swing back. */
export class Gusts {
  private list: Blast[] = []

  add(at: Cell, power: number): void {
    this.list.push({ at: { col: at.col, row: at.row }, age: 0, power })
  }

  clear(): void {
    this.list = []
  }

  carry(by: Cell): void {
    this.list.forEach((k) => (k.at = moved(k.at, by)))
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
        if (Math.abs(bend) >= 0.6 / p.fine) {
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

/* Row by row its crown is laid aside, the more the higher; from near each point goes by itself. */
function bow(p: Screen, g: Ground, tree: Tree, x: number, y: number, bend: number): void {
  const { fine, px32 } = p
  const wide = p.w * fine
  const c0 = Math.round(tree.col) - x
  const r0 = Math.round(tree.row - (g.floor[Math.round(tree.row) * g.w + Math.round(tree.col)] ?? 0)) - y
  const first = Math.max(0, x - HALF)
  const last = Math.min(p.w - 1, x + HALF)
  const ofTree = (o: number): boolean => o >= 0 && g.top[o] - g.floor[o] > 1 && Math.abs(Math.floor(o / g.w) - tree.row) < 5
  for (let j = Math.max(0, Math.round(y - tree.high - 4) * fine); j < Math.min(p.h, y - 2) * fine; j++) {
    const k = y - (j + 0.5) / fine + 0.5
    const off = Math.round(bend * Math.min(1, k / tree.high) ** 1.5 * fine)
    const row = Math.floor(j / fine) + r0
    if (off === 0 || row < 0 || row >= g.h) {
      continue
    }
    kept.fill(0)
    for (let i = first; i <= last; i++) {
      const c = i + c0
      if (c >= 0 && c < g.w && ofTree(g.cell[row * g.w + c])) {
        const from = j * wide + i * fine
        kept.set(px32.subarray(from, from + fine), (i - first) * fine)
      }
    }
    for (let q = 0; q < (last - first + 1) * fine; q++) {
      const to = first * fine + q + off
      if (kept[q] !== 0 && to >= 0 && to < wide) {
        px32[j * wide + to] = kept[q]
      }
    }
  }
}
