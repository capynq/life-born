import { bayer, clamp, mix } from '../base/math'
import type { Screen } from '../base/screen'
import type { Lens } from '../view/lens'
import type { Trail } from '../trail/trail'
import { BIT, KNOT, MOST_BITS, THREAD } from '../trail/trail.constants'

const BREATH = [190, 210, 235] as const
const DUST = [150, 135, 130] as const
const CORE = [255, 215, 150] as const
const SMOKE_S = 1.5
/* Knots further apart than this were not laid in one flight. */
const BREAK = 60

/* The bent threads behind her, the warm smoke between them, and the loose bits. */
export class TrailPaint {
  private readonly ink: [number, number, number] = [255, 0, 0]

  paint(s: Screen, l: Lens, trail: Trail): void {
    for (let k = 1; k < trail.laid; k++) {
      this.piece(s, l, trail.knots, trail.knotAt(k), trail.knotAt(k - 1))
    }
    for (let n = 0; n < MOST_BITS; n++) {
      if (trail.age[n] < trail.life[n]) {
        this.bit(s, l, trail, n)
      }
    }
  }

  private piece(s: Screen, l: Lens, k: Float32Array, a: number, b: number): void {
    const age = k[b + KNOT.age]
    const strong = k[b + KNOT.a]
    if (age > THREAD.life || (strong < 0.02 && k[a + KNOT.a] < 0.02) || Math.hypot(k[a] - k[b], k[a + 1] - k[b + 1]) > BREAK) {
      return
    }
    const f = 1 - age / THREAD.life
    this.ink[1] = mix(90, 200, f)
    this.ink[2] = mix(50, 140, f * f)
    for (let side = -1; side <= 1; side += 2) {
      const w = k[b + KNOT.wide] * (1 + age * 0.9) * side
      const w0 = k[a + KNOT.wide] * (1 + k[a + KNOT.age] * 0.9) * side
      s.beam(l.x(k[a] + k[a + KNOT.nx] * w0), l.y(k[a + 1] + k[a + KNOT.ny] * w0), l.x(k[b] + k[b + KNOT.nx] * w), l.y(k[b + 1] + k[b + KNOT.ny] * w), this.ink, strong * f * f * 0.3)
    }
    if (age < SMOKE_S) {
      const g = 1 - age / SMOKE_S
      this.smoke(s, l.x(k[b]), l.y(k[b + 1]), (1.2 + age * 4) * l.z * 0.8, g, strong * 0.2 * g)
      s.beam(l.x(k[a]), l.y(k[a + 1]), l.x(k[b]), l.y(k[b + 1]), CORE, strong * g * g * 0.5)
    }
  }

  private smoke(s: Screen, x: number, y: number, wide: number, g: number, a: number): void {
    const n = Math.round(wide)
    for (let j = -n; j <= n; j++) {
      for (let i = -n; i <= n; i++) {
        const d = Math.hypot(i, j) / (wide + 0.5)
        if (d < 1 && g * (1 - d) * 0.8 > bayer(Math.floor(x) + i, Math.floor(y) + j)) {
          s.add(x + i, y + j, 255, mix(90, 190, g), mix(40, 110, g), a)
        }
      }
    }
  }

  private bit(s: Screen, l: Lens, t: Trail, n: number): void {
    const f = 1 - t.age[n] / t.life[n]
    const x = l.x(t.bx[n])
    const y = l.y(t.by[n])
    if (t.kind[n] === BIT.ember) {
      s.add(x, y, 255, mix(80, 230, f), mix(30, 150, f * f), f)
      if (f > 0.6) {
        s.add(x + 1, y, 255, 160, 70, f * 0.5)
      }
    } else if (t.kind[n] === BIT.puff) {
      s.disc(x, y, t.size[n] * l.z * (0.5 + (1 - f) * 1.6), BREATH, f * f * 0.32)
    } else {
      s.disc(x, y, clamp(t.size[n] * l.z * (0.6 + (1 - f)), 0.4, 9), DUST, f * 0.4)
    }
  }
}
