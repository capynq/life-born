import { mix, smooth } from '../base/math'
import { RELIEF_S, RHYTHM, WANT } from './breath.constants'

/* How he breathes. Thin air is felt little by little, and one breath of new air ends it at once. */
export class Breath {
  /* How much he wants air, 0 to 1. */
  want = 0
  /* The breaths he took, and how hard he breathes out just now, 0 to 1. */
  n = 0
  out = 0
  /* 1 as new air comes, and gone after a deep breath. */
  relief = 0
  private phase: number = RHYTHM.out

  /* `calm`: for eyes that want less motion nothing swells with it. */
  constructor(private readonly calm = false) {}

  step(dt: number, air: number): void {
    const to = 1 - smooth(0, WANT.from, air)
    this.want = to > this.want ? Math.min(to, this.want + dt / WANT.comes) : Math.max(to, this.want - dt / WANT.goes)
    this.relief = Math.max(0, this.relief - dt / RELIEF_S)
    this.phase += dt / mix(RHYTHM.rest, RHYTHM.short, this.calm ? 0 : this.want)
    if (this.phase >= 1) {
      this.phase %= 1
      this.n++
    }
    this.out = this.calm ? 0.5 : this.phase < RHYTHM.out ? Math.sin((this.phase / RHYTHM.out) * Math.PI) : 0
  }

  /* New air: he breathes out what he had, deeply, if he was short of it. */
  fresh(): void {
    this.relief = Math.max(this.relief, smooth(0, 0.3, this.want))
    if (this.relief > 0) {
      this.phase = 0
      this.n++
    }
  }
}
