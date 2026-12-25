import { clamp, hash, mix, smooth } from '../../base/math'
import type { Breath } from '../../flight/breath'
import { FORE } from '../ground/ground.constants'
import type { Puffs } from '../craft/puffs'
import type { Pilot } from './pilot'
import { CLOUD, CLOUD_INK, FOGGED, HEAVY, STOPS } from './winded.constants'

/* What thin air does to him on foot: small clouds at his mouth, fog on his glass, a slower step, and now and then he has to stop. */
export class Winded {
  private breaths = 0
  private stops = 0
  private walked = 0
  private stood = 0
  /* Seconds left of catching his breath. */
  private left = 0

  constructor(private readonly puffs: Puffs) {}

  /* No stop is under way or coming due; how many he has made stays. */
  rest(): void {
    this.left = this.stood = this.walked = 0
  }

  /* One step of time; `able`: nothing else keeps his body busy. True while he catches his breath and goes nowhere. */
  step(dt: number, q: Pilot, b: Breath, able: boolean): boolean {
    q.pace = 1 - HEAVY * b.want
    q.fog = FOGGED * smooth(0.05, 0.75, b.want) * (0.82 + 0.18 * b.out)
    q.heave = b.out
    if (b.n !== this.breaths) {
      this.breaths = b.n
      this.cloud(q, Math.max(b.want, b.relief), b.relief)
    }
    const spent = able && b.want > STOPS.from
    if (!spent) {
      this.rest()
      q.spent = false
      return false
    }
    const goes = q.gait > 0
    this.stood = goes ? 0 : this.stood + dt
    this.walked += goes ? dt : 0
    this.left = Math.max(0, this.left - dt)
    if (this.walked > this.due) {
      this.stops++
      this.walked = 0
      this.left = STOPS.lasts
    }
    q.spent = this.left > 0 || (q.goal === null && this.stood > STOPS.stands)
    return this.left > 0
  }

  private get due(): number {
    return this.stops === 0 ? STOPS.first : mix(STOPS.apart[0], STOPS.apart[1], hash(this.stops, 211))
  }

  private cloud(q: Pilot, want: number, relief: number): void {
    if (want < CLOUD.from) {
      return
    }
    const c = Math.cos(q.look)
    const s = Math.sin(q.look)
    const big = 1 + relief
    const a = CLOUD.a * clamp(0.45 + want)
    for (let k = 0; k < CLOUD.bits * big; k++) {
      const n = this.breaths * 7 + k
      const v = CLOUD.v * big * (0.6 + 0.8 * hash(n, 212))
      const off = (hash(n, 213) - 0.5) * 6 * big
      this.puffs.add({
        x: q.col + c * CLOUD.ahead, y: q.row + s * 2 + 0.5, z: (q.spent ? CLOUD.low : CLOUD.z) + q.climb,
        vx: q.vx * CLOUD.along + c * v - s * off, vy: q.vy * CLOUD.along + (s * v + c * off) * FORE * 0.6, vz: CLOUD.up * (0.6 + hash(n, 214)),
        life: CLOUD.life * (0.7 + 0.5 * hash(n, 215)) * big, r: CLOUD.r * big, grow: CLOUD.grow * big, c: CLOUD_INK, a,
      })
    }
  }
}
