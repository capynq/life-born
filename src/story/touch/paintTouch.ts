import { TAU } from '../base/math'
import type { Screen } from '../base/screen'
import { FILLS, LED, RINGED } from './touch.constants'

const DOTS = Math.ceil(TAU * FILLS.r)

/* It fills from the top as the hand stays; `f`: how much of it is full, null for calm eyes. */
export function paintTouch(s: Screen, x: number, y: number, f: number | null): void {
  const { r, dim, full, calm, c } = FILLS
  for (let k = 0; k < DOTS; k++) {
    const a = (k / DOTS) * TAU - TAU / 4
    s.add(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), ...c, f === null ? calm : k < f * DOTS ? full : dim)
  }
}

/* The ring of the landing on the place he goes for: whole, however bright the ground is. */
export function paintLed(s: Screen, at: { x: number; y: number }): void {
  const [x, y] = [Math.round(at.x), Math.round(at.y)]
  const { rx, ry } = RINGED
  const { ink, dark, half, edge, light, glow } = LED
  s.glow(x, y, light, ink, glow, 5)
  for (let j = -ry - 3; j <= ry + 3; j++) {
    for (let i = -rx - 3; i <= rx + 3; i++) {
      const f = Math.hypot(i / rx, j / ry)
      const off = Math.abs(((f - 1) * f) / Math.hypot(i / rx ** 2, j / ry ** 2))
      if (off <= half + 1) {
        s.ink(x + i, y + j, off <= half ? ink : dark, off <= half ? 1 : edge)
      }
    }
  }
}
