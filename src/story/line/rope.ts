import { hash } from '../base/math'
import { SEEN } from './line.constants'

interface Spot { x: number; y: number }

/* The rope as one sees it, a chain of points from the hook to the hand: it hangs, it whips, and it is straight when it is drawn. */
export class Rope {
  readonly x = new Float32Array(SEEN.points)
  readonly y = new Float32Array(SEEN.points)
  private readonly px = new Float32Array(SEEN.points)
  private readonly py = new Float32Array(SEEN.points)

  begin({ x, y }: Spot): void {
    for (const [at, v] of [[this.x, x], [this.y, y], [this.px, x], [this.py, y]] as const) {
      at.fill(v)
    }
  }

  /* A jolt across it, as when it is shot or snaps tight. */
  whip(a: number, b: Spot, by = 1): void {
    const n = SEEN.points - 1
    const [nx, ny] = [-Math.sin(a), Math.cos(a)]
    for (let k = 1; k < n; k++) {
      const go = Math.sin((k / n) * Math.PI * 3 + hash(k, Math.round(b.x)) * 0.8) * SEEN.whip * by * Math.sin((k / n) * Math.PI)
      this.px[k] -= nx * go * 0.12
      this.py[k] -= ny * go * 0.12
    }
  }

  /* Under strain it is straight, whatever it was before. `how`: how hard it is drawn, 0 to 1. */
  private draw(dt: number, far: Spot, hand: Spot, how: number): void {
    const n = SEEN.points - 1
    const go = 1 - Math.exp(-dt * SEEN.draws * how)
    for (let k = 1; k < n; k++) {
      const [mx, my] = [(far.x + ((hand.x - far.x) * k) / n - this.x[k]) * go, (far.y + ((hand.y - far.y) * k) / n - this.y[k]) * go]
      this.x[k] += mx
      this.y[k] += my
      this.px[k] += mx * 0.6
      this.py[k] += my * 0.6
    }
  }

  /* `long`: the length of the rope between the two, `down`: how it falls. */
  step(dt: number, far: Spot, hand: Spot, long: number, down: number, how = 0): void {
    this.draw(dt, far, hand, how)
    const { x, y, px, py } = this
    const n = SEEN.points - 1
    const keeps = SEEN.keeps ** (dt * 120)
    for (let k = 1; k < n; k++) {
      const [ax, ay] = [x[k], y[k]]
      x[k] += (ax - px[k]) * keeps
      y[k] += (ay - py[k]) * keeps + down * dt * dt
      px[k] = ax
      py[k] = ay
    }
    const each = Math.max(long, Math.hypot(far.x - hand.x, far.y - hand.y)) / n
    for (let p = 0; p < SEEN.passes; p++) {
      x[0] = far.x
      y[0] = far.y
      x[n] = hand.x
      y[n] = hand.y
      for (let i = 0; i < n; i++) {
        const k = p % 2 === 0 ? i : n - 1 - i
        const [dx, dy] = [x[k + 1] - x[k], y[k + 1] - y[k]]
        const d = Math.hypot(dx, dy)
        if (d <= each) {
          continue
        }
        const off = (d - each) / d
        const [a, b] = k === 0 ? [0, 1] : k === n - 1 ? [1, 0] : [0.5, 0.5]
        x[k] += dx * off * a
        y[k] += dy * off * a
        x[k + 1] -= dx * off * b
        y[k + 1] -= dy * off * b
      }
    }
    x[0] = far.x
    y[0] = far.y
    x[n] = hand.x
    y[n] = hand.y
  }
}
