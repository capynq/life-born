import { hash, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { PANES } from '../look/yard/house.constants'
import { HOME } from './alive.constants'

const SHADE: RGB = [104, 62, 52]
const HAIR: RGB = [66, 40, 44]

/* Whether somebody is at home behind this window. */
export const isLit = (n: number): boolean => hash(n, 77) > HOME.dark

/* Somebody goes by behind a window of the house now and then, or stops there and looks out. */
export function paintPassers(s: Screen, X: number, Y: number, g: number, t: number): void {
  if (g < 0.6) {
    return
  }
  for (let n = 0; n < PANES.length; n++) {
    const [px, py, r] = PANES[n]
    const [cx, cy] = [Math.round(X + px * g), Math.round(Y + py * g)]
    if (!isLit(n) || cx < -9 || cy < -9 || cx > s.w + 9 || cy > s.h + 9) {
      continue
    }
    const every = HOME.everyS + hash(n, 41) * HOME.everyS
    const now = t + hash(n, 42) * every
    const [round, age] = [Math.floor(now / every), now % every]
    const stops = hash(n, round + 43) > 0.6 ? HOME.looksS : 0
    if (age > HOME.passS + stops) {
      continue
    }
    const half = HOME.passS / 2
    const way = age < half ? smooth(0, 1, age / half) - 1 : age < half + stops ? 0 : smooth(0, 1, (age - half - stops) / half)
    const dir = hash(n, round + 44) > 0.5 ? 1 : -1
    behind(s, cx, cy, (r - 2) * g, way * dir * (r + 3) * g, stops === 0 ? Math.abs(Math.sin(age * 7)) * 0.7 : 0)
  }
}

/* A head and shoulders, as far as the round glass shows them. */
function behind(s: Screen, cx: number, cy: number, q: number, off: number, bob: number): void {
  const R = Math.round(q)
  for (let v = -R; v <= R; v++) {
    for (let u = -R; u <= R; u++) {
      if (u * u + v * v > R * R + 1) {
        continue
      }
      const [i, j] = [u - off, v + 0.5 + bob]
      const head = i * i + (j + q * 0.1) ** 2 < (q * 0.42) ** 2
      const body = j > q * 0.34 && Math.abs(i) < q * (0.4 + 0.5 * (j / q - 0.34))
      if (head || body) {
        s.ink(cx + u, cy + v, head && j < -q * 0.12 ? HAIR : SHADE, 0.9)
      }
    }
  }
}
