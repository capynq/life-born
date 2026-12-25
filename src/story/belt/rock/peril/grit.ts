import { hash } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import type { Spot } from '../../look/lodeLine'
import { DUST, GRIT } from '../rock.constants'

interface Grain extends Spot { vx: number; vy: number; age: number; life: number; c: number }

/* Dust and small stones off the rock. Nothing draws them down again. */
export class Grit {
  private readonly all: Grain[] = []
  private n = 0

  /* One grain; `way` is where it goes, `wide` how far off that it may. */
  puff({ x, y }: Spot, way: number, wide: number, fast = 1): void {
    if (this.all.length >= GRIT.most) {
      return
    }
    const q = this.n++
    const a = way + (hash(q, 61) - 0.5) * 2 * wide
    const v = GRIT.pace * fast * (0.35 + hash(q, 62))
    this.all.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: GRIT.least + GRIT.more * hash(q, 63), c: Math.floor(hash(q, 64) * DUST.length) })
  }

  step(dt: number): void {
    const { all } = this
    for (let k = all.length - 1; k >= 0; k--) {
      const p = all[k]
      p.age += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      if (p.age > p.life) {
        all[k] = all[all.length - 1]
        all.pop()
      }
    }
  }

  paint(s: Screen, X: number, Y: number, light: number): void {
    for (const p of this.all) {
      s.ink(X + p.x, Y + p.y, DUST[p.c], (1 - (p.age / p.life) ** 2) * (0.45 + 0.5 * light))
    }
  }
}
