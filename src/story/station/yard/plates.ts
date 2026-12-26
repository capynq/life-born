import { mix, smooth } from '../../base/math'
import { tow, type Hung } from '../loads/tow'
import type { Spot } from '../plans/plan'
import type { Solid } from '../walk/solid'
import type { Make } from '../ships/make'
import { Rim } from './rim'
import { PLATE } from './yard.constants'

export const middleOf = (make: Make, seat: number): Spot => {
  const { x0, x1, top, foot } = make.seat(seat)
  const x = (x0 + x1) / 2
  return { x, y: (top(x) + foot(x)) / 2 }
}

/* The one plate he is busy with: on his cord, on its way to a seat, or sitting there with a gap about it. */
export class Plates {
  towed: Hung | null = null
  going: (Hung & { f: number; ax: number; ay: number; seat: number }) | null = null
  rim: Rim | null = null

  constructor(private readonly make: () => Make) {}

  /* He has none, and can take one. */
  get free(): boolean {
    return this.towed === null && this.going === null && this.rim === null
  }

  clear(): void {
    this.towed = this.going = this.rim = null
  }

  take({ x, y }: Spot): void {
    this.towed = { x, y, vx: 0, vy: 0, turn: 0 }
  }

  set(seat: number): void {
    const k = this.towed
    if (k !== null) {
      this.going = { ...k, f: 0, ax: k.x, ay: k.y, seat }
      this.towed = null
    }
  }

  /* True as it comes to sit. */
  step(dt: number, on: Solid, him: Spot): boolean {
    if (this.towed !== null) {
      tow(on, this.towed, him.x, him.y, PLATE.cord, dt)
    }
    this.rim?.cool(dt)
    const g = this.going
    if (g === null) {
      return false
    }
    g.f += dt / PLATE.sets
    const f = smooth(0, 1, g.f)
    const to = middleOf(this.make(), g.seat)
    g.x = mix(g.ax, to.x, f)
    g.y = mix(g.ay, to.y, f) - Math.sin(f * Math.PI) * 12
    g.turn *= Math.exp(-dt * 6)
    if (g.f < 1) {
      return false
    }
    this.going = null
    this.rim = new Rim(this.make(), g.seat)
    return true
  }
}
