import { fartherThan, nearImage } from './period'

interface Centre {
  cx: number
  cy: number
}

const UP_LEFT = { x: -Math.SQRT1_2, y: -Math.SQRT1_2 }

/* The faint light a lost world has: the glow of the nearest galaxy, a unit direction toward its centre (up and left when there is none). */
export function ambientAt(x: number, y: number, centres: readonly Centre[], period: number): { x: number; y: number } {
  let best = Infinity
  let ux = 0
  let uy = 0
  for (const g of centres) {
    const dx = nearImage(g.cx, x, period) - x
    const dy = nearImage(g.cy, y, period) - y
    if (fartherThan(dx, dy, best)) {
      continue
    }
    const d = Math.hypot(dx, dy)
    if (d > 0 && d < best) {
      best = d
      ux = dx / d
      uy = dy / d
    }
  }
  return best === Infinity ? UP_LEFT : { x: ux, y: uy }
}
