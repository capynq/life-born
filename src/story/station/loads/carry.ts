import { mix, smooth } from '../../base/math'
import { ARM, SET_S, STAYS, type Load } from './carry.constants'
import type { Spot } from '../plans/plan'
import type { Solid } from '../walk/solid'
import { tow, type Hung } from './tow'

export interface Towed extends Hung { load: Load }

/* What he has taken: it comes along behind him on a cord, one after the other, until it is set where it belongs. */
export class Carry {
  readonly behind: Towed[] = []
  /* All of them go in, one after the other. */
  private all = false
  /* On its way from his hand to where it belongs. */
  going: (Towed & { f: number; ax: number; ay: number; to: Spot }) | null = null

  constructor(private readonly on: Solid) {}

  take(load: Load, x: number, y: number, turn: number): void {
    this.behind.push({ load, x, y, vx: 0, vy: 0, turn })
  }

  has(load: Load): boolean {
    return this.behind.some((k) => k.load === load) || this.going?.load === load
  }

  /* What is on his cord and hers to have. */
  get hers(): boolean {
    return this.behind.some((k) => !STAYS.has(k.load))
  }

  /* What goes into her next. */
  get first(): Load | undefined {
    return this.behind.find((k) => !STAYS.has(k.load))?.load
  }

  /* False when there is nothing to set into her. */
  set(): boolean {
    this.all = this.hers || this.going !== null
    return this.all
  }

  /* The tip of a rod goes to its place on that, a cell into what wants it. False while something else is on its way. */
  mend(to: Spot, load: Load = 'tip'): boolean {
    if (this.going !== null) {
      return false
    }
    this.send(this.behind.findIndex((k) => k.load === load), to)
    return this.going !== null
  }

  private send(at: number, to: Spot): void {
    const [k] = at < 0 ? [] : this.behind.splice(at, 1)
    this.going = k === undefined ? null : { ...k, f: 0, ax: k.x, ay: k.y, to }
  }

  /* What has just come to where it belongs. */
  step(dt: number, x: number, y: number): Load | null {
    let [hx, hy] = [x, y]
    let cord: number = ARM.cord
    for (const k of this.behind) {
      tow(this.on, k, hx, hy, cord, dt)
      hx = k.x
      hy = k.y
      cord = ARM.next
    }
    if (this.all && this.going === null) {
      this.send(this.behind.findIndex((k) => !STAYS.has(k.load)), this.on.plan.dock)
      this.all = this.going !== null
    }
    const g = this.going
    if (g === null) {
      return null
    }
    g.f += dt / SET_S
    const f = smooth(0, 1, g.f)
    g.x = mix(g.ax, g.to.x, f)
    g.y = mix(g.ay, g.to.y, f) - Math.sin(f * Math.PI) * 10
    g.turn += dt * 1.5
    if (g.f < 1) {
      return null
    }
    this.going = null
    return g.load
  }
}
