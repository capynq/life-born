import type { Hands } from '../../../hands/hands'
import type { End } from '../../../line/swing'
import { FORE, WET } from '../../ground/ground.constants'
import { SPRAY } from '../../land.constants'
import type { Haul } from '../haul'

/* What the rope draws over the ground, and what goes on by itself once it is let go of. */
export class Drag {
  readonly slides: { haul: Haul; vx: number; vy: number }[] = []
  private marks = 0

  constructor(private readonly hands: Hands) {}

  /* Over the ground, along what is in its way, and with a furrow behind it. */
  moves(dt: number, haul: Haul, far: Pick<End, 'x' | 'y' | 'vx' | 'vy'>): void {
    const { bench: { here, tracks, puffs }, loose } = this.hands
    const [x, y] = [far.x + far.vx * dt, far.y + far.vy * dt]
    if (haul.may(x, y * FORE)) {
      far.x = x
      far.y = y
    } else if (haul.may(x, far.y * FORE)) {
      far.x = x
      far.vy = 0
    } else if (haul.may(far.x, y * FORE)) {
      far.y = y
      far.vx = 0
    } else {
      far.vx = 0
      far.vy = 0
    }
    haul.goes(far.x, far.y * FORE, far.vx, far.vy, dt)
    const v = Math.hypot(far.vx, far.vy)
    this.marks += v * dt
    if (this.marks > 9 && v > 10) {
      this.marks = 0
      const [col, row] = [far.x, far.y * FORE]
      if (here.wet(col, row) > WET.land) {
        tracks.ring(col, row)
        puffs.splash(col, row, SPRAY)
      } else {
        tracks.print(col, row)
        loose.dust({ col, row }, 1 + Math.min(2, Math.floor(haul.mass / 2)))
      }
    }
  }

  /* What was let go of goes on by itself till the ground has stopped it. */
  step(dt: number): void {
    for (let k = this.slides.length - 1; k >= 0; k--) {
      const one = this.slides[k]
      const { haul } = one
      const far = { x: haul.what.col, y: haul.what.row / FORE, vx: one.vx, vy: one.vy }
      brakes(far, haul.holds() * dt)
      if (haul.lasts()) {
        this.moves(dt, haul, far)
      }
      one.vx = far.vx
      one.vy = far.vy
      if (Math.hypot(far.vx, far.vy) < 2 || !haul.lasts()) {
        this.slides.splice(k, 1)
      }
    }
  }
}

/* The ground, or the water, takes so much of its speed. */
export function brakes(b: { vx: number; vy: number }, by: number): void {
  const v = Math.hypot(b.vx, b.vy)
  const k = v <= by ? 0 : (v - by) / v
  b.vx *= k
  b.vy *= k
}
