import type { Ground } from '../ground/ground'
import { OVER } from './edge.constants'

/* So many steps, and each lays the whole table anew. */
const STEPS = 24

interface Table {
  from: Uint32Array
  to: Uint32Array
  on: Uint32Array
}

const between = (a: number, b: number, k: number): number => Math.round(a + (b - a) * k)

function mixed(a: number, b: number, k: number): number {
  return (0xff000000 | (between((a >> 16) & 255, (b >> 16) & 255, k) << 16) | (between((a >> 8) & 255, (b >> 8) & 255, k) << 8) | between(a & 255, b & 255, k)) >>> 0
}

/* Each ground has its colours from the land about it. Where she comes to another it still wears those of the one before, and its own come slowly. */
export class Dyes {
  /* What each ground is dyed with by itself. */
  private readonly own = new WeakMap<Uint32Array, { bare: Uint32Array; green: Uint32Array }>()
  private tables: Table[] = []
  private share = 1

  carry(from: Ground, to: Ground): void {
    const own = this.own.get(to.bare) ?? { bare: to.bare.slice(), green: to.green.slice() }
    this.own.set(to.bare, own)
    this.tables = [{ from: from.bare.slice(), to: own.bare, on: to.bare }, { from: from.green.slice(), to: own.green, on: to.green }]
    this.share = 0
    this.tables.forEach(({ from: k, on }) => on.set(k))
  }

  step(dt: number): void {
    if (this.share >= 1) {
      return
    }
    const was = Math.floor(this.share * STEPS)
    this.share = Math.min(1, this.share + dt / OVER.dyes)
    if (Math.floor(this.share * STEPS) === was) {
      return
    }
    for (const { from, to, on } of this.tables) {
      for (let k = 0; k < on.length; k++) {
        on[k] = from[k] === to[k] ? to[k] : mixed(from[k], to[k], this.share)
      }
    }
  }
}
