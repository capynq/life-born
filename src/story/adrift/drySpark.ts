import { hash, TAU } from '../base/math'
import type { Screen } from '../base/screen'
import type { Pose } from '../paint/shipPaint'
import { SPARK } from './adrift.constants'

const NOZZLE = 0.44

/* The engine is asked and does not answer: a few grains of fire at the nozzle, and a breath of smoke. */
export class DrySpark {
  private readonly x = new Float32Array(SPARK.most)
  private readonly y = new Float32Array(SPARK.most)
  private readonly vx = new Float32Array(SPARK.most)
  private readonly vy = new Float32Array(SPARK.most)
  private readonly age = new Float32Array(SPARK.most).fill(SPARK.lifeS)
  private next = 0
  private due = 0
  private struck = 9

  step(dt: number, asked: boolean, pose: Pose): void {
    this.due -= dt
    this.struck += dt
    for (let k = 0; k < SPARK.most; k++) {
      this.age[k] += dt
      this.x[k] += this.vx[k] * dt
      this.y[k] += this.vy[k] * dt
    }
    if (asked && this.due <= 0) {
      this.strike(pose)
    }
  }

  strike({ heading, len }: Pose, grains: number = SPARK.grains): void {
    this.due = SPARK.every
    this.struck = 0
    for (let k = 0; k < grains; k++) {
      const n = this.next++
      const o = n % SPARK.most
      const a = heading + Math.PI + (hash(n, 81) - 0.5) * TAU * 0.24
      const v = SPARK.fast * (0.35 + hash(n, 82)) * (len / 17)
      this.x[o] = -Math.cos(heading) * len * NOZZLE
      this.y[o] = -Math.sin(heading) * len * NOZZLE
      this.vx[o] = Math.cos(a) * v
      this.vy[o] = Math.sin(a) * v
      this.age[o] = hash(n, 83) * SPARK.lifeS * 0.4
    }
  }

  paint(s: Screen, p: Pose): void {
    if (this.struck < 0.7) {
      const f = this.struck / 0.7
      const back = p.len * (NOZZLE + 0.35 * f)
      s.disc(p.x - Math.cos(p.heading) * back, p.y - Math.sin(p.heading) * back, p.len * (0.06 + 0.13 * f), [120, 116, 130], 0.3 * (1 - f))
    }
    for (let k = 0; k < SPARK.most; k++) {
      const f = 1 - this.age[k] / SPARK.lifeS
      if (f > 0) {
        s.add(p.x + this.x[k], p.y + this.y[k], 255, 120 + 120 * f, 60 + 90 * f * f, 0.3 + 0.7 * f)
      }
    }
  }
}
