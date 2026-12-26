import { turnTo } from '../../base/math'
import type { Solid } from '../walk/solid'
import { ARM } from './carry.constants'

/* What hangs on a cord. */
export interface Hung { x: number; y: number; vx: number; vy: number; turn: number }

/* The hull is hard for it too, as long as the cord gives way. */
function slip(on: Solid, k: Hung, dt: number): void {
  const [x, y] = [k.x + k.vx * dt, k.y + k.vy * dt]
  const caught = on.hard(k.x, k.y)
  if (caught || !on.hard(x + Math.sign(k.vx) * ARM.wide, k.y)) {
    k.x = x
  }
  if (caught || !on.hard(k.x, y + Math.sign(k.vy) * ARM.wide)) {
    k.y = y
  }
}

/* A cord only pulls: what is slack drifts on. */
export function tow(on: Solid, k: Hung, x: number, y: number, cord: number, dt: number): void {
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
  slip(on, k, dt)
  if (d > cord * 2.2) {
    k.x = x - (dx / d) * cord * 2.2
    k.y = y - (dy / d) * cord * 2.2
  }
}
