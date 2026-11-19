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

/* peculiar velocity u under Hubble drag: u' = g - H u */
export function cosmicKick(b: Bodies, dt: number, hubble: number): void {
  const n = b.count
  const { vx, vy, ax, ay } = b
  const keep = Math.exp(-hubble * dt)
  for (let i = 0; i < n; i++) {
    vx[i] = vx[i] * keep + ax[i] * dt
    vy[i] = vy[i] * keep + ay[i] * dt
  }
}

/* physical position r' = H r + u, exact for H constant over the step, of either sign */
export function cosmicDrift(b: Bodies, dt: number, hubble: number): void {
  const n = b.count
  const { x, y, vx, vy } = b
  const stretch = Math.exp(hubble * dt)
  const carry = hubble !== 0 ? (stretch - 1) / hubble : dt
  for (let i = 0; i < n; i++) {
    x[i] = x[i] * stretch + vx[i] * carry
    y[i] = y[i] * stretch + vy[i] * carry
  }
}
