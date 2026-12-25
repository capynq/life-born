import { hash } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { SPARKS } from '../../../hands/things/inks.constants'
import { FIRE } from '../../belt.constants'
import type { Spot } from '../../look/lodeLine'
import { FLAME } from '../rock.constants'

interface Spark extends Spot { vx: number; vy: number; age: number; life: number; c: number }

/* The flame of his torch as it is seen, wherever something on the rock is burnt by it. */
export class Torchlight {
  flame: Spot | null = null
  private bites = false
  private lit = false
  private readonly sparks: Spark[] = []
  private due = 0
  private n = 0

  /* It burns there in this step. */
  burn({ x, y }: Spot, bites: boolean): void {
    this.flame = { x, y }
    this.bites = bites
    this.lit = true
  }

  /* What burns no more is out; its sparks fly on. */
  step(dt: number): void {
    this.flame = this.lit ? this.flame : null
    this.lit = false
    const { sparks, flame } = this
    if (flame !== null) {
      for (this.due += dt * FLAME.sparks * (this.bites ? 1 : 0.25); this.due >= 1; this.due--) {
        const q = this.n++
        const a = -Math.PI / 2 + (hash(q, 81) - 0.5) * 4.4
        const v = 18 + 46 * hash(q, 82)
        sparks.push({ ...flame, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.25 + 0.6 * hash(q, 84), c: hash(q, 85) < 0.4 ? 0 : 1 })
      }
    }
    for (let k = sparks.length - 1; k >= 0; k--) {
      const p = sparks[k]
      p.age += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      if (p.age > p.life) {
        sparks.splice(k, 1)
      }
    }
  }

  paint(s: Screen, X: number, Y: number): void {
    for (const p of this.sparks) {
      s.ink(X + p.x, Y + p.y, SPARKS[p.c], 1 - (p.age / p.life) ** 3)
    }
    const { flame } = this
    if (flame !== null) {
      s.glow(X + flame.x, Y + flame.y, 22, FIRE.light, 0.75, 5)
      s.glow(X + flame.x, Y + flame.y, 7, FIRE.hot, 1, 4)
      s.ink(X + flame.x, Y + flame.y, FIRE.hot)
    }
  }
}
