import { hash, TAU } from '../../base/math'
import type { Puffs } from '../../land/craft/puffs'
import type { Cell } from '../../land/here'
import type { Role } from './role'
import { BURST, SHINE, type Burst } from './roles.constants'

const between = ([a, b]: readonly [number, number], k: number): number => a + (b - a) * k

/* Small lights that fly off from what they do. */
export class Sparks {
  private n = 0

  constructor(private readonly puffs: Pick<Puffs, 'add'> | null, readonly calm: boolean) {}

  /* `high`: so far over the ground there. */
  fly(what: Burst, role: Role, at: Cell, high: number): void {
    const { n, fast, up, life, fall } = BURST[what]
    const inks = SHINE[role]
    for (let k = 0; k < (this.calm ? Math.ceil(n / 3) : n); k++) {
      const q = this.n++
      const a = hash(q, 61) * TAU
      const v = between(fast, hash(q, 62))
      this.puffs?.add({ x: at.col, y: at.row, z: high, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: between(up, hash(q, 63)), life: life * (0.6 + 0.6 * hash(q, 64)), r: 0.8, grow: 0, c: inks[q % inks.length], a: 1, fall })
    }
  }
}
