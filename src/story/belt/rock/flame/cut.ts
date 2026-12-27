import { clamp } from '../../../base/math'
import type { Lead } from '../../../force/force'
import type { Lode } from '../../family'
import type { Spot } from '../../look/lodeLine'
import { FLAME, SEAM } from '../rock.constants'

/* What was done along the seam of one lump: how far each place has given way, how hot it is, and whether it was torn. */
export class Cut {
  readonly open: Float32Array
  readonly heat: Float32Array
  readonly torn: Uint8Array
  /* The flame, and how fast it has gone of late. */
  readonly at: Spot = { x: 0, y: 0 }
  pace = 0
  /* For how long it has burned since it was lit. */
  private lit = 0
  /* It is on the seam. */
  on = false

  constructor(readonly lode: Lode) {
    const n = lode.line.length
    this.open = new Float32Array(n)
    this.heat = new Float32Array(n)
    this.torn = new Uint8Array(n)
  }

  /* Which place of the seam is nearest to one. */
  nearest({ x, y }: Spot): number {
    let [best, least] = [0, Infinity]
    this.lode.line.forEach((p, k) => {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2
      if (d < least) {
        least = d
        best = k
      }
    })
    return best
  }

  begin(at: Spot): void {
    Object.assign(this.at, this.lode.line[this.nearest(at)])
    this.pace = 0
    this.lit = 0
  }

  /* So much of it was torn. */
  get ragged(): number {
    return this.torn.reduce((n, k) => n + k, 0) / this.torn.length
  }

  get done(): boolean {
    return this.open.reduce((n, v) => n + (v >= 1 ? 1 : 0), 0) >= this.open.length * FLAME.enough
  }

  private run(to: Spot, most: number, dt: number): void {
    const { at } = this
    const [dx, dy] = [to.x - at.x, to.y - at.y]
    const d = Math.hypot(dx, dy)
    const go = Math.min(d, most * dt)
    if (d > 0) {
      at.x += (dx / d) * go
      at.y += (dy / d) * go
    }
    this.pace += (go / dt - this.pace) * (1 - Math.exp(-dt / FLAME.feels))
  }

  /* The next place that still holds, looked for on both sides; by the way one pushes only there. */
  private ahead(k: number, push: number): number {
    const { open } = this
    for (let n = 0; n < open.length; n++) {
      for (const way of push === 0 ? [1, -1] : [push]) {
        const i = k + n * way
        if (i >= 0 && i < open.length && open[i] < 1) {
          return i
        }
      }
    }
    return k
  }

  private byKey({ wx, wy }: Lead, dt: number): void {
    const { line } = this.lode
    const k = this.nearest(this.at)
    const [a, b] = [line[Math.max(0, k - 1)], line[Math.min(line.length - 1, k + 1)]]
    const along = ((b.x - a.x) * wx + (b.y - a.y) * wy) / (Math.hypot(b.x - a.x, b.y - a.y) || 1)
    const push = Math.abs(along) > 0.35 ? Math.sign(along) : 0
    const i = this.ahead(k, push)
    const next = line[clamp(k + Math.sign(i - k), 0, line.length - 1)]
    this.run(next, push === 0 ? FLAME.own : FLAME.pushed, dt)
  }

  /* A hand that lies by the seam where it still holds leads the flame there; else it goes on by itself. */
  private isBy(to: Spot): boolean {
    const k = this.nearest(to)
    const p = this.lode.line[k]
    return this.open[k] < 1 && Math.hypot(p.x - to.x, p.y - to.y) < FLAME.snap
  }

  private byHand(to: Spot, dt: number): void {
    this.run(this.lode.line[this.nearest(to)], FLAME.hand, dt)
  }

  /* One step of the flame. */
  burn(lead: Lead, dt: number, strength: number): void {
    this.lit += dt
    if (lead.mouse && this.isBy(lead)) {
      this.byHand(lead, dt)
    } else {
      this.byKey(lead, dt)
    }
    const { at, open, heat, torn, pace, lode: { line } } = this
    this.on = false
    const power = dt * SEAM.melt * strength * Math.max(1, pace / FLAME.slow)
    line.forEach((p, k) => {
      const off = Math.hypot(p.x - at.x, p.y - at.y)
      if (off < SEAM.wide) {
        this.on = true
        if (open[k] < 1) {
          open[k] = Math.min(1, open[k] + power * (1 - off / SEAM.wide / 2))
          torn[k] ||= pace > FLAME.clean && this.lit > FLAME.mildS ? 1 : 0
        }
        heat[k] = 1
      }
    })
  }

  cool(dt: number): void {
    const { heat } = this
    for (let k = 0; k < heat.length; k++) {
      heat[k] = Math.max(0, heat[k] - dt * SEAM.cools)
    }
  }
}
