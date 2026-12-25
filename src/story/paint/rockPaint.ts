import { bayer, clamp, hash, ramp, smooth, TAU } from '../base/math'
import type { Screen } from '../base/screen'
import type { Lens } from '../view/lens'
import type { Rock } from '../system/storySystem'

const STONE = [ramp('#15131d', '#2c2733', '#4b4450', '#776c70', '#a89a94'), ramp('#12151f', '#262c3a', '#434c5c', '#6c7888', '#a2aebb'), ramp('#1a1218', '#38262a', '#5e4038', '#8e6450', '#c09070'), ramp('#101a26', '#28394c', '#4c6680', '#88a8c0', '#d4e8f4')] as const

/* The ship's own light on the stones she passes: where, and how strong. */
export interface Lamp {
  x: number
  y: number
  a: number
}

/* How far a stone reaches at each bearing, in steps of a whole turn. */
const EDGE_STEPS = 64

function edgesOf(shape: number): Float32Array {
  return Float32Array.from({ length: EDGE_STEPS }, (_, k) => {
    const a = (k / EDGE_STEPS) * TAU
    return 0.84 + 0.13 * Math.sin(a * 2 + shape) + 0.09 * Math.sin(a * 3 + shape * 2.3) + 0.05 * Math.sin(a * 7 + shape)
  })
}

export class RockPaint {
  private readonly shapes = new Map<number, Float32Array>()

  paint(s: Screen, l: Lens, rocks: readonly Rock[], t: number, lamp: Lamp): void {
    for (const k of rocks) {
      if (!l.sees(k.x, k.y, k.size * 1.4)) {
        continue
      }
      const inks = STONE[k.icy ? 3 : k.shape % 7 === 0 ? 2 : k.shape % 2]
      const r = k.size * l.z
      if (r >= 1.3) {
        this.stone(s, l, k, t, lamp)
        continue
      }
      const x = Math.round(l.x(k.x))
      const y = Math.round(l.y(k.y))
      s.ink(x, y, inks[3], clamp(l.z * 1.8, 0.16, 1))
      if (r > 0.9) {
        s.ink(x + 1, y, inks[1])
      }
    }
  }

  private stone(s: Screen, l: Lens, k: Rock, t: number, lamp: Lamp): void {
    let edges = this.shapes.get(k.shape)
    if (edges === undefined) {
      edges = edgesOf(k.shape)
      this.shapes.set(k.shape, edges)
    }
    const inks = STONE[k.icy ? 3 : k.shape % 7 === 0 ? 2 : k.shape % 2]
    const x = Math.round(l.x(k.x))
    const y = Math.round(l.y(k.y))
    const r = k.size * l.z
    const away = Math.hypot(k.x, k.y) || 1
    const lx = -k.x / away
    const ly = -k.y / away
    const turn = k.a * 9 + t * k.spin
    const c = Math.cos(turn)
    const e = Math.sin(turn)
    const gx = lamp.x - k.x
    const gy = lamp.y - k.y
    const gd = Math.hypot(gx, gy) || 1
    const warm = lamp.a * (1 - smooth(20, 120, gd))
    const reach = Math.ceil(r * 1.3)
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        const step = Math.floor(((Math.atan2(j, i) - turn) / TAU) * EDGE_STEPS)
        const edge = r * edges[((step % EDGE_STEPS) + EDGE_STEPS) % EDGE_STEPS]
        const d = Math.hypot(i, j) / edge
        if (d > 1) {
          continue
        }
        const nz = Math.sqrt(1 - d * d)
        const pit = r > 4 ? (hash(Math.round((i * c + j * e) / 2) * 31 + Math.round((j * c - i * e) / 2) + k.shape * 7, 9) - 0.5) * 0.34 : 0
        const v = ((i / edge) * lx + (j / edge) * ly) * 0.85 + nz * 0.35 + pit
        const b = bayer(x + i, y + j)
        s.ink(x + i, y + j, inks[clamp(Math.floor(v * 4 + 0.6 + b * 0.9), 0, 4)])
        const q = warm > 0.02 ? clamp((((i / edge) * gx + (j / edge) * gy) / gd) * 0.8 + nz * 0.4) * warm : 0
        if (q > b * 0.5) {
          s.add(x + i, y + j, 255, 190, 100, q * 0.6)
        }
      }
    }
  }
}
