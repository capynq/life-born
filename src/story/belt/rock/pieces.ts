import type { Screen } from '../../base/screen'
import { hash } from '../../base/math'
import type { Body } from '../../station/walk/body'
import { BODY } from '../../station/walk/walk.constants'
import type { Lump } from '../../station/loads/carry.constants'
import { shine } from '../../station/look/lights'
import { layPlate } from '../../station/view/fore'
import { spriteOf } from '../../station/view/sprites'
import { ORE } from '../belt.constants'
import type { Lode } from '../family'
import { widest } from '../look/rim'
import { BROKEN, PIECE } from './rock.constants'

export interface Piece {
  /* Where it was in the stone. */
  lode: Lode
  is: 'ore' | Lump
  x: number
  y: number
  vx: number
  vy: number
  turn: number
  spin: number
  age: number
  /* How near he has to be. */
  reach: number
}

/* What has come free of the stone and goes its own way, faster the farther out it is, until his hand has it or it is out of his reach. */
export class Pieces {
  readonly all: Piece[] = []
  private n = 0

  /* A whole lump leaves slowly, a broken one in all directions. `side` is the one away from him. */
  kick(lode: Lode, whole: boolean, side: number): void {
    const { x, y, form } = lode
    const q = this.n++ * 3 + Math.round(x)
    const spin = (hash(q, 23) - 0.5) * 2 * PIECE.spin
    if (whole) {
      this.all.push({ lode, is: `lump${form}`, x, y, vx: side * PIECE.aside, vy: -PIECE.up, turn: 0, spin: spin * 0.5, age: 0, reach: PIECE.reach + widest(form) * 0.5 })
      return
    }
    for (let k = 0; k < BROKEN.n; k++) {
      this.all.push({ lode, is: 'ore', x: x + BROKEN.aside[k] * 0.2, y: y - 3, vx: BROKEN.aside[k], vy: -BROKEN.up[k], turn: k * 2, spin: spin * (3 - k), age: 0, reach: PIECE.reach })
    }
  }

  /* All of them get a push aside. */
  push(vx: number): void {
    for (const p of this.all) {
      p.vx += vx
    }
  }

  /* The one his hands have now: its weight is his from here on. No one is out there without `b`. */
  step(dt: number, b: Body | null): Piece | null {
    for (const p of this.all) {
      p.age += dt
      p.vy -= PIECE.away * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.turn += p.spin * dt
    }
    if (b === null) {
      return null
    }
    const k = this.all.findIndex((p) => p.age > PIECE.freeS && Math.hypot(p.x - b.x, p.y - b.y + BODY.middle) < p.reach)
    if (k < 0) {
      return null
    }
    const [p] = this.all.splice(k, 1)
    if (b.mode === 'air' || b.mode === 'lost') {
      b.vx += (p.vx - b.vx) * PIECE.heavy
      b.vy += (p.vy - b.vy) * PIECE.heavy
    }
    return p
  }

  /* Those that are out of the picture leave the list. */
  gone(top: number, wide: number): Piece[] {
    const out = this.all.filter((p) => p.y < top - PIECE.over || Math.abs(p.x) > wide + PIECE.wide)
    for (const p of out) {
      this.all.splice(this.all.indexOf(p), 1)
    }
    return out
  }

  paint(s: Screen, X: number, Y: number, sun: number): void {
    for (const p of this.all) {
      const [x, y] = [Math.floor(X + p.x), Math.floor(Y + p.y)]
      const lump = spriteOf(p.is, p.turn)
      layPlate(s, lump, x, y)
      shine(s, lump, x, y, PIECE.shines)
      s.glow(x, y, p.is === 'ore' ? 14 : 26, ORE.glow, 0.34 + 0.14 * sun, 4)
    }
  }
}
