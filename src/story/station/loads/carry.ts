import { mix, smooth, turnTo } from '../../base/math'
import { ARM, SET_S, type Load } from './carry.constants'
import { HULL, type Solid } from '../walk/solid'

export interface Towed {
  load: Load
  x: number
  y: number
  vx: number
  vy: number
  turn: number
}

/* What he has taken: it comes along behind him on a cord, one after the other, until it is set into his ship. */
export class Carry {
  readonly behind: Towed[] = []
  /* All of them go in, one after the other. */
  private all = false
  /* On its way from his hand into her. */
  going: (Towed & { f: number; ax: number; ay: number }) | null = null

  constructor(private readonly ground: Solid = HULL) {}

  take(load: Load, x: number, y: number, turn: number): void {
    this.behind.push({ load, x, y, vx: 0, vy: 0, turn })
  }

  has(load: Load): boolean {
    return this.behind.some((k) => k.load === load) || this.going?.load === load
  }

  /* False when there is nothing to set into her. */
  set(): boolean {
    this.all = this.behind.length > 0 || this.going !== null
    return this.all
  }

  private next(): void {
    const k = this.behind.shift()
    this.all = k !== undefined
    this.going = k === undefined ? null : { ...k, f: 0, ax: k.x, ay: k.y }
  }

  /* What has just gone into her. */
  step(dt: number, x: number, y: number): Load | null {
    let [hx, hy] = [x, y]
    let cord: number = ARM.cord
    for (const k of this.behind) {
      this.tow(k, hx, hy, cord, dt)
      hx = k.x
      hy = k.y
      cord = ARM.next
    }
    if (this.all && this.going === null) {
      this.next()
    }
    const g = this.going
    if (g === null) {
      return null
    }
    g.f += dt / SET_S
    const f = smooth(0, 1, g.f)
    const { hatch } = this.ground.plan
    g.x = mix(g.ax, hatch.x, f)
    g.y = mix(g.ay, hatch.y, f) - Math.sin(f * Math.PI) * 10
    g.turn += dt * 1.5
    if (g.f < 1) {
      return null
    }
    this.going = null
    return g.load
  }

  /* The hull is hard for it too, as long as the cord gives way. */
  private slip(k: Towed, dt: number): void {
    const [x, y] = [k.x + k.vx * dt, k.y + k.vy * dt]
    const { ground } = this
    const caught = ground.hard(k.x, k.y)
    if (caught || !ground.hard(x + Math.sign(k.vx) * ARM.wide, k.y)) {
      k.x = x
    }
    if (caught || !ground.hard(k.x, y + Math.sign(k.vy) * ARM.wide)) {
      k.y = y
    }
  }

  /* A cord only pulls: what is slack drifts on. */
  private tow(k: Towed, x: number, y: number, cord: number, dt: number): void {
    const [dx, dy] = [x - k.x, y - k.y]
    const d = Math.hypot(dx, dy) || 1
    if (d > cord) {
      const pull = (d - cord) * 9
      k.vx += (dx / d) * pull * dt
      k.vy += (dy / d) * pull * dt
      k.turn += turnTo(k.turn, Math.atan2(dy, dx) + (dx < 0 ? Math.PI : 0)) * Math.min(1, dt * 1.2)
    }
    const slow = Math.exp(-dt * 1.7)
    k.vx *= slow
    k.vy *= slow
    this.slip(k, dt)
    if (d > cord * 2.2) {
      k.x = x - (dx / d) * cord * 2.2
      k.y = y - (dy / d) * cord * 2.2
    }
  }
}
