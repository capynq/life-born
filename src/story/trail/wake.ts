import { clamp, hash, TAU } from '../base/math'
import type { Needs } from '../flight/needs'
import { Pour } from './pour'
import type { Ship } from '../flight/ship'
import { BIT } from './trail.constants'
import type { Trail } from './trail'

/* What her engines and her hurts leave in space. `unit` is one cell of her at zoom 1 in space's own measure. */
export class Wake {
  private readonly fire = new Pour()
  private readonly gas = new Pour()
  private readonly sparks = new Pour()
  private readonly soot = new Pour()
  private readonly breath = new Pour()

  constructor(private readonly trail: Trail) {}

  step(dt: number, s: Ship, n: Needs, unit: number, sip: number): void {
    this.engines(dt, s, unit)
    this.drink(dt, s, n, unit, sip)
    this.hurts(dt, s, n, unit)
  }

  private engines(dt: number, s: Ship, unit: number): void {
    const { trail } = this
    const c = Math.cos(s.heading)
    const e = Math.sin(s.heading)
    const small = unit * 0.654
    const wide = Math.max(1, unit)
    const side = Math.abs(s.jet.x)
    if (trail.due(dt)) {
      trail.knot(s.x - c * 11 * small, s.y - e * 11 * small, s.field.wx, s.field.wy, s.main.x * (0.75 + 0.25 * s.boost.x), s.heading, 7.5 * small)
    }
    for (let q = this.fire.take(dt, 14 * s.main.x + 26 * s.boost.x + 22 * side + 26 * s.retro.x); q > 0; q--) {
      const k = this.fire.n++
      const r = hash(k, 31) - 0.5
      const main = s.main.x + s.boost.x
      const pick = hash(k, 32) * (main + side + s.retro.x)
      if (pick < main) {
        const v = 70 + 60 * hash(k, 33)
        trail.bit(s.x - (c * 12 + e * r * 14) * small, s.y - (e * 12 - c * r * 14) * small, s.vx - (c * v + e * r * 40) * wide, s.vy - (e * v - c * r * 40) * wide, 0.5 + hash(k, 34) * 0.9, BIT.ember)
      } else if (pick < main + side) {
        const to = -Math.sign(s.jet.x)
        trail.bit(s.x + (c * r * 12 - e * to * 7) * small, s.y + (e * r * 12 + c * to * 7) * small, s.vx - e * to * 60 + c * r * 20, s.vy + c * to * 60 + e * r * 20, 0.45, BIT.puff, 1.1 * small)
      } else {
        const to = k % 2 === 0 ? -1 : 1
        trail.bit(s.x + (c * 10 - e * to * 4) * small, s.y + (e * 10 + c * to * 4) * small, s.vx + c * 70 - e * to * 34, s.vy + e * 70 + c * to * 34, 0.5, BIT.puff, 1.2 * small)
      }
    }
  }

  /* The gas she drinks is drawn to her in threads. */
  private drink(dt: number, s: Ship, n: Needs, unit: number, sip: number): void {
    if (sip <= 0 || n.fuel >= 1) {
      return
    }
    for (let q = this.gas.take(dt, 60 * clamp(sip / 0.05)); q > 0; q--) {
      const k = this.gas.n++
      const a = hash(k, 35) * TAU
      const d = (16 + 16 * hash(k, 36)) * unit
      const life = 0.5 + 0.3 * hash(k, 37)
      const c = Math.cos(a)
      const e = Math.sin(a)
      this.trail.bit(s.x + c * d, s.y + e * d, s.vx - (c * d * 1.75) / life - e * 14 * unit, s.vy - (e * d * 1.75) / life + c * 14 * unit, life, BIT.ember)
    }
  }

  /* What is hurt shows itself: sparks at the fin, soot behind the engine, breath out of the window. */
  private hurts(dt: number, s: Ship, n: Needs, unit: number): void {
    const { fins, engine, window } = n.parts
    const c = Math.cos(s.heading) * unit
    const e = Math.sin(s.heading) * unit
    const x = (u: number, v: number): number => s.x + (c * u - e * v) * 9
    const y = (u: number, v: number): number => s.y + (e * u + c * v) * 9
    for (let q = fins < 0.6 ? this.sparks.take(dt, 0.4 + 3 * (0.6 - fins) * (0.4 + Math.abs(s.turn))) : 0; q > 0; q--) {
      const k = this.sparks.n++
      for (let j = 0; j < 4; j++) {
        const a = hash(k, 38) * TAU + hash(k * 5 + j, 39) - 0.5
        const v = (24 + 34 * hash(k * 5 + j, 40)) * unit
        this.trail.bit(x(-0.3, n.side * 0.62), y(-0.3, n.side * 0.62), s.vx + Math.cos(a) * v, s.vy + Math.sin(a) * v, 0.3 + 0.4 * hash(k * 5 + j, 41), BIT.ember)
      }
    }
    for (let q = engine < 0.6 ? this.soot.take(dt, (4 + 22 * (0.6 - engine)) * s.main.x) : 0; q > 0; q--) {
      const k = this.soot.n++
      const r = hash(k, 42) - 0.5
      this.trail.bit(x(-1, 0.45), y(-1, 0.45), s.vx - c * 46 - e * r * 26, s.vy - e * 46 + c * r * 26, 0.8 + 0.8 * hash(k, 43), BIT.grit, (1.1 + hash(k, 44)) * unit)
    }
    for (let q = window < 0.62 && n.air > 0 ? this.breath.take(dt, 2 + 12 * (0.62 - window)) : 0; q > 0; q--) {
      const k = this.breath.n++
      const r = hash(k, 45) - 0.5
      this.trail.bit(x(0.5, -0.2), y(0.5, -0.2), s.vx + e * 34 + c * r * 16, s.vy - c * 34 + e * r * 16, 0.5 + 0.4 * hash(k, 46), BIT.puff, 0.7 * unit)
    }
  }
}
