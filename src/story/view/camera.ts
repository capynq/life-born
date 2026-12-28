import { clamp, mix, smooth } from '../base/math'
import { Soft } from '../base/soft'
import type { World } from '../system/storySystem'
import { MOON } from '../system/system.constants'
import { BOTH } from '../flight/first/first.constants'
import type { Ship } from '../flight/ship'
import { HIGH } from '../flight/ship.constants'

/* The view leads a little ahead of her, slow and soft; beside a world it sinks to it. */
export class Camera {
  x = 0
  y = 0
  zoom = 1
  /* 1 beside her; far below it the whole system is one point of light, for a ship that arrives. */
  far = 1
  /* 1 beside her as well; less as the whole system comes into the picture. */
  wide = 1
  /* A world that is to be in the picture with her, as far as the view goes back for it. */
  both: Pick<World, 'x' | 'y' | 'r'> | null = null
  /* Her light is on: the view sinks no closer to a world meanwhile, or what it lies on would slip out of its reach. */
  still = false
  private sunk = 0
  private last: Camera['both'] = null
  private readonly shares = new Soft(0, BOTH.eager)
  private readonly ox = new Soft(0, 1.9)
  private readonly oy = new Soft(0, 1.9)
  private readonly lz = new Soft(0, 1.5)

  /* How far the view is drawn back from her in all: what is only near her lets go by it. */
  get out(): number {
    return this.far * this.wide
  }

  step(s: Ship, dt: number, w: number, h: number): void {
    const f = s.field
    const v = s.speed
    const sinks = f.world === null ? 0 : f.near * (1 - smooth(110, 230, v))
    const near = this.still ? Math.min(sinks, this.sunk) : sinks
    this.sunk = near
    const base = h / HIGH
    const full = f.world === null ? 1 : (h * 0.4) / Math.max(MOON.nearest, f.world.r)
    const free = base * (1 - 0.24 * smooth(330, 760, v))
    const { share, fit, x: bx, y: by } = this.takes(s, dt, w, h, base)
    const to = mix(mix(Math.log(free), Math.log(Math.min(free, fit)), share), Math.log(Math.max(base, full)), near)
    const own = Math.exp(this.lz.step(to, dt))
    this.zoom = own * this.far
    const lead = Math.min(0.5, (0.27 * Math.min(w, h * 1.4)) / own / Math.max(1, v))
    let ax = mix((s.vx - f.vx) * lead, bx, share)
    let ay = mix((s.vy - f.vy) * lead, by + (BOTH.foot - BOTH.top) / 2 / own, share)
    if (f.world !== null) {
      ax = mix(ax, f.world.x - s.x, near * 0.72)
      ay = mix(ay, f.world.y - s.y, near * 0.72)
    }
    /* She never leaves the picture, whatever happens. */
    const mx = (w * 0.4) / own
    const my = (h * 0.38) / own
    this.x = s.x + clamp(this.ox.step(ax, dt), -mx, mx)
    this.y = s.y + clamp(this.oy.step(ay, dt), -my, my)
  }

  /* How far back the view has to go for both, and what lies between them, from her; none of it where that is too far. */
  private takes(s: Ship, dt: number, w: number, h: number, base: number): { share: number; fit: number; x: number; y: number } {
    this.last = this.both ?? this.last
    const { both, last } = this
    if (last === null) {
      return { share: 0, fit: Infinity, x: 0, y: 0 }
    }
    const [dx, dy] = [last.x - s.x, last.y - s.y]
    const needs = Math.min((w - 2 * BOTH.side) / (Math.abs(dx) + last.r), (h - BOTH.top - BOTH.foot) / (Math.abs(dy) + last.r))
    const share = this.shares.step(both === null ? 0 : smooth(0.7, 1, needs / (base * BOTH.least)), dt)
    return { share, fit: Math.max(needs, base * BOTH.least), x: (dx + Math.sign(dx) * last.r) / 2, y: (dy + Math.sign(dy) * last.r) / 2 }
  }

  settle(s: Ship, w: number, h: number): void {
    for (let k = 0; k < 600; k++) {
      this.step(s, 1 / 60, w, h)
    }
  }
}
