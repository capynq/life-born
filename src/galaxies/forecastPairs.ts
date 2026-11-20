import { enclosedFraction } from '../features/halos/model'
import type { Swarm, Work } from './forecastSwarm'

/* One pass over the pairs at the end of a step: accelerations (the sim's halo pair law, softened, with the pair's NFW enclosed fraction), meetings along the step's chord, and the pairs close enough for drag. Offsets are comoving at the frame's scale; stretch = a(t) / a0 turns them physical. */
export function pairPass(s: Swarm, w: Work, stretch: number, hubble: number, period: number, G: number, soft2: number, meet: number, capture: number): void {
  const { qx, qy, ux, uy, ax, ay, m, rt, r50, alive } = s
  const { startX, startY } = w
  const n = m.length
  const half = 0.49 * period
  ax.fill(0)
  ay.fill(0)
  w.near = 0
  w.meetings = 0
  for (let i = 0; i < n; i++) {
    if (alive[i] === 0) {
      continue
    }
    const xi = qx[i]
    const yi = qy[i]
    const sxi = xi - startX[i]
    const syi = yi - startY[i]
    const mi = m[i]
    let axi = 0
    let ayi = 0
    for (let j = i + 1; j < n; j++) {
      if (alive[j] === 0) {
        continue
      }
      let dx = qx[j] - xi
      let dy = qy[j] - yi
      if (period > 0) {
        if (dx > half || dx < -half) {
          dx -= period * Math.round(dx / period)
        }
        if (dy > half || dy < -half) {
          dy -= period * Math.round(dy / period)
        }
      }
      const px = dx * stretch
      const py = dy * stretch
      const d2 = px * px + py * py
      const d = Math.sqrt(d2)
      const denom = d2 + soft2
      const reach = rt[i] + rt[j]
      const inside = reach > 0 && d < reach ? enclosedFraction(d / reach) : 1
      const f = denom > 0 ? (G * inside) / (denom * Math.sqrt(denom)) : 0
      const mj = m[j]
      axi += f * mj * px
      ayi += f * mj * py
      ax[j] -= f * mi * px
      ay[j] -= f * mi * py
      if (d < Math.max(rt[i], rt[j])) {
        w.nearI[w.near] = i
        w.nearJ[w.near] = j
        w.near++
      }
      const ex = qx[j] - startX[j] - sxi
      const ey = qy[j] - startY[j] - syi
      const x0 = dx - ex
      const y0 = dy - ey
      const r = (meet * (r50[i] + r50[j])) / stretch
      const r2 = r * r
      const e2 = ex * ex + ey * ey
      const along = x0 * ex + y0 * ey
      const t = e2 > 0 ? Math.min(1, Math.max(0, -along / e2)) : 0
      const cx = x0 + t * ex
      const cy = y0 + t * ey
      const vx = ux[j] - ux[i] + hubble * px
      const vy = uy[j] - uy[i] + hubble * py
      if (cx * cx + cy * cy < r2 && !(vx * vx + vy * vy > (capture * G * (mi + mj)) / (r50[i] + r50[j]))) {
        const outside = x0 * x0 + y0 * y0 - r2
        const enter = outside > 0 && e2 > 0 ? (-along - Math.sqrt(Math.max(0, along * along - e2 * outside))) / e2 : 0
        w.meetI[w.meetings] = i
        w.meetJ[w.meetings] = j
        w.meetF[w.meetings] = Math.min(t, Math.max(0, enter))
        w.meetings++
      }
    }
    ax[i] += axi
    ay[i] += ayi
  }
}
