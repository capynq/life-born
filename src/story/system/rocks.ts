import type { Rock } from './storySystem'

/* What the stones meet. */
export interface Hull {
  x: number
  y: number
  vx: number
  vy: number
}

/* The belts go round, stones that were hit swing back to their places, and the ship pushes those she touches: `hit` hears how hard. */
export function moveRocks(rocks: readonly Rock[], t: number, dt: number, ship: Hull, reach: number, hit: (rock: Rock, force: number) => void): void {
  for (const k of rocks) {
    const a = k.a + t * k.rate
    if (k.dx !== 0 || k.vx !== 0) {
      k.vx -= (k.dx * 0.12 + k.vx * 0.45) * dt
      k.vy -= (k.dy * 0.12 + k.vy * 0.45) * dt
      k.dx += k.vx * dt
      k.dy += k.vy * dt
    }
    k.x = Math.cos(a) * k.r + k.dx
    k.y = Math.sin(a) * k.r + k.dy
    const dx = k.x - ship.x
    const dy = k.y - ship.y
    const touch = k.size + reach
    if (Math.abs(dx) > touch || Math.abs(dy) > touch) {
      continue
    }
    const d = Math.hypot(dx, dy) || 1
    if (d > touch) {
      continue
    }
    const nx = dx / d
    const ny = dy / d
    const into = Math.max(0, (ship.vx - k.vx) * nx + (ship.vy - k.vy) * ny)
    k.dx += nx * (touch - d)
    k.dy += ny * (touch - d)
    if (into > 4) {
      k.vx += nx * into * 1.15
      k.vy += ny * into * 1.15
      hit(k, into)
    }
  }
}
