import { hash, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { WARMTH } from '../look/yard/house.constants'
import type { HerPane, ShipLook } from './make'

const GREEN: RGB = [176, 220, 140]
const LEAVES: readonly RGB[] = [[188, 224, 124], [112, 172, 92], [62, 116, 78]]
const TRUNK: RGB = [92, 66, 50]
/* So many cells lie between two bars of a long window. */
const BARS = 11

/* How far the light about a round window, a long one and a garden is seen. */
const HALO = {
  round: (w: number, _: number, g: number): number => 3 + w * 2.4 * g,
  long: (_: number, h: number, g: number): number => 4 + (h * 2 + 12) * g,
  garden: (w: number, h: number, g: number): number => 6 + Math.max(h, w * 0.5) * 1.7 * g,
} as const

/* One lit window. */
export function pane(s: Screen, [i, j]: readonly [number, number], r: number, g: number, salt: number): void {
  const q = Math.max(0, Math.round((r - 2) * g))
  const more = hash(salt, 3) > 0.7 ? 60 : 0
  for (let v = -q; v <= q; v++) {
    for (let u = -q; u <= q; u++) {
      if (u * u + v * v <= q * q + 1) {
        s.set(i + u, j + v, 255, v > 0 ? 180 : 206, (v > 0 ? 98 : 122) + more)
      }
    }
  }
  s.glow(i, j, HALO.round(r, 0, g), WARMTH, 0.4, 5)
}

/* A room with a long window: bars before it, darker toward its foot. */
function long(s: Screen, [i, j]: readonly [number, number], w: number, h: number, g: number): void {
  const [a, b] = [Math.max(1, Math.round(w * g)), Math.max(0, Math.round(h * g))]
  for (let v = -b; v <= b; v++) {
    for (let u = -a; u <= a; u++) {
      const bar = g >= 0.7 && (Math.round(u / g) + 990) % BARS === 0
      if (!bar && !(b > 1 && Math.abs(v) === b && Math.abs(u) === a)) {
        s.set(i + u, j + v, 252, 202 - (v + b) * 6, 126 - (v + b) * 7)
      }
    }
  }
  s.glow(i, j, HALO.long(w, h, g), WARMTH, 0.35, 5)
}

/* A garden of hers in its own light: crowns of trees under a pale sky. */
function garden(s: Screen, [i, j]: readonly [number, number], { w, h, salt }: HerPane, g: number): void {
  const [a, b] = [Math.max(1, Math.round(w * g)), Math.max(1, Math.round(h * g))]
  const inside = (u: number, v: number): boolean => (w < h * 1.6 ? (u / a) ** 2 + (v / b) ** 2 <= 1 : Math.abs(v) <= b && Math.abs(u) <= a && Math.abs(u) + Math.abs(v) < a + b - 2 * g)
  for (let v = -b; v <= b; v++) {
    for (let u = -a; u <= a; u++) {
      if (!inside(u, v)) {
        continue
      }
      const x = u / g + w
      const tree = Math.floor(x / 9)
      const crown = -h * 0.35 + hash(tree, salt + 40) * h * 0.9 + Math.abs((x % 9) - 4.5) ** 1.6 * 0.5
      const y = v / g
      if (y > h * 0.75) {
        s.ink(i + u, j + v, LEAVES[2])
      } else if (y > crown) {
        s.ink(i + u, j + v, y > crown + h * 0.55 && Math.abs((x % 9) - 4.5) < 1 ? TRUNK : LEAVES[y < crown + 2 ? 0 : hash(Math.floor(x / 2) + Math.floor(y / 2) * 77, salt) > 0.4 ? 1 : 2])
      } else {
        s.set(i + u, j + v, 170 - (y + h) * 2, 196 - (y + h) * 1.5, 150)
      }
    }
  }
  s.glow(i, j, HALO.garden(w, h, g), GREEN, 0.28, 6)
}

/* The windows of the ship: they go with her. */
export function paintHerPanes(s: Screen, { make, hull }: ShipLook, X: number, Y: number, g: number): void {
  for (const one of make.panes(hull)) {
    const at = [Math.round(X + one.x * g), Math.round(Y + one.y * g)] as const
    const off = Math.max(HALO[one.kind](one.w, one.h, g), one.w * g, one.h * g) + 1
    if (at[0] < -off || at[1] < -off || at[0] > s.w + off || at[1] > s.h + off) {
      continue
    }
    if (one.kind === 'round') {
      pane(s, at, one.w, g, one.salt)
    } else if (one.kind === 'long') {
      long(s, at, one.w, one.h, g)
    } else {
      garden(s, at, one, g)
    }
  }
}
