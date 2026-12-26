import { clamp, mix, smooth } from '../base/math'
import { Soft } from '../base/soft'
import { MOON } from '../system/system.constants'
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
    const near = f.world === null ? 0 : f.near * (1 - smooth(110, 230, v))
    const base = h / HIGH
    const full = f.world === null ? 1 : (h * 0.4) / Math.max(MOON.nearest, f.world.r)
    const to = mix(Math.log(base * (1 - 0.24 * smooth(330, 760, v))), Math.log(Math.max(base, full)), near)
    const own = Math.exp(this.lz.step(to, dt))
    this.zoom = own * this.far
    const lead = Math.min(0.5, (0.27 * Math.min(w, h * 1.4)) / own / Math.max(1, v))
    let ax = (s.vx - f.vx) * lead
    let ay = (s.vy - f.vy) * lead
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

  settle(s: Ship, w: number, h: number): void {
    for (let k = 0; k < 600; k++) {
      this.step(s, 1 / 60, w, h)
    }
  }
}
