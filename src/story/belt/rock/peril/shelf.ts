import { clamp, hash } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { ORE } from '../../belt.constants'
import { paintRelief } from '../../look/paintRelief'
import type { Patch, Slab } from '../../look/slab'
import type { Grit } from './grit'
import { DARK, SLAB } from '../rock.constants'

/* The slab in the ground: its crack is there to be seen from the start, after a knock it groans, and then it lets go. */
export class Shelf {
  state: 'whole' | 'groans' | 'gone'
  s = 0
  /* It on its way out. */
  piece: { x: number; y: number; vx: number; vy: number; turn: number; patch: Patch } | null = null
  private due = 0
  private n = 0

  /* `goes`: it leaves the ground now, and here is its picture. */
  constructor(readonly slab: Slab, private readonly grit: Grit, private readonly goes: () => Patch | null) {
    this.state = slab.gone ? 'gone' : 'whole'
  }

  knock(): boolean {
    if (this.state !== 'whole') {
      return false
    }
    this.state = 'groans'
    return true
  }

  /* How far its crack is open: not evenly, but in jerks. */
  get open(): number {
    const f = (this.s / SLAB.groansS) * SLAB.jerks
    return clamp((Math.floor(f) + clamp((f % 1) * 7)) / SLAB.jerks)
  }

  /* It has moved in just this step. */
  jerks(dt: number): boolean {
    const f = SLAB.jerks / SLAB.groansS
    return this.state === 'groans' && Math.floor(this.s * f) !== Math.floor((this.s - dt) * f)
  }

  under(x: number): boolean {
    return x > this.slab.x0 - 2 && x < this.slab.x1 + 2
  }

  private dust(n: number, fast: number): void {
    const { x0, was, deep } = this.slab
    for (let k = 0; k < n; k++) {
      const i = Math.floor(hash(this.n++, 65) * was.length)
      this.grit.puff({ x: x0 + i, y: was[i] + deep[i] }, -Math.PI / 2, 1.1, fast)
    }
  }

  step(dt: number): void {
    if (this.state === 'groans') {
      this.s += dt
      this.due += dt * SLAB.dust * (0.25 + this.open)
      this.dust(Math.floor(this.due), 0.8)
      this.due %= 1
      if (this.s >= SLAB.groansS) {
        this.leave()
      }
    }
    const p = this.piece
    if (p !== null) {
      p.vy -= SLAB.away * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.turn += SLAB.spin * dt
    }
  }

  private leave(): void {
    const { x0, x1, was } = this.slab
    this.state = 'gone'
    this.dust(SLAB.grit, 1.8)
    const patch = this.goes()
    if (patch !== null) {
      this.piece = { x: (x0 + x1) / 2, y: Math.min(...was) - 2 + patch.h / patch.scale / 2, vx: SLAB.aside * Math.sign(x0), vy: -SLAB.up, turn: 0, patch }
    }
  }

  paint(s: Screen, X: number, Y: number, star: number, inks: Uint32Array): void {
    const { piece, slab: { x0, was, deep } } = this
    if (piece !== null) {
      if (Y + piece.y > -80) {
        paintRelief(s, piece.patch, { x: X + piece.x, y: Y + piece.y, turn: piece.turn, size: 1, star }, inks)
      }
      return
    }
    if (this.state === 'gone') {
      return
    }
    const wide = this.state === 'groans' ? 1 + Math.round(SLAB.opens * this.open) : 1
    was.forEach((y, k) => {
      const at = y + deep[k]
      if (wide === 1 && hash(k >> 2, 66) < 0.3) {
        return
      }
      for (let d = 0; d < wide; d++) {
        s.ink(X + x0 + k, Y + at - d, DARK.crack, wide === 1 ? 0.6 : 1)
      }
      if (wide > 2 && k % 5 === 0) {
        s.glow(X + x0 + k, Y + at, 7, ORE.glow, 0.32 * this.open, 3)
      }
    })
  }
}
