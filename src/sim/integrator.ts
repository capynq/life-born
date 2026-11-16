import type { Bodies } from './bodies'

export function kick(b: Bodies, dt: number): void {
  const n = b.count
  const vx = b.vx
  const vy = b.vy
  const ax = b.ax
  const ay = b.ay
  for (let i = 0; i < n; i++) {
    vx[i] += ax[i] * dt
    vy[i] += ay[i] * dt
  }
}

export function drift(b: Bodies, dt: number): void {
  const n = b.count
  const x = b.x
  const y = b.y
  const vx = b.vx
  const vy = b.vy
  for (let i = 0; i < n; i++) {
    x[i] += vx[i] * dt
    y[i] += vy[i] * dt
  }
}
