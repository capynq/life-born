import { bayer } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import { BURST, FIRE_INK, GUST } from '../danger.constants'

const RING = { from: 14, thick: 20, far: 190 } as const

/* The blast as it runs out over the ground, a pale rim with grass laid flat behind it. */
export function paintRing(p: Screen, here: Here, at: Cell, age: number): void {
  const x = here.x(at.col)
  const y = here.y(at.row, at.col)
  const r = RING.from + age * GUST.pace
  const much = 1 - r / RING.far
  if (much <= 0) {
    return
  }
  for (let j = Math.max(0, Math.ceil(y - r * FORE)); j <= Math.min(p.h - 1, y + r * FORE); j++) {
    const v = (j - y) / FORE
    const out = Math.sqrt(Math.max(0, r * r - v * v))
    const inner = Math.sqrt(Math.max(0, (r - RING.thick) ** 2 - v * v)) * (Math.abs(v) < r - RING.thick ? 1 : 0)
    for (const side of [-1, 1]) {
      for (let q = Math.floor(inner); q <= out; q++) {
        const f = (Math.hypot(q, v) - r + RING.thick) / RING.thick
        if (f * f * much * 1.3 > bayer(q, j)) {
          p.add(x + side * q, j, 255, 224, 176, 0.5 * much + 0.1)
        }
      }
    }
  }
}

/* The moment it strikes: a white ball that is gone at once. */
export function paintFlash(p: Screen, here: Here, at: { x: number; y: number }, age: number): void {
  const f = 1 - age / BURST.flash
  if (f > 0) {
    const x = here.x(at.x)
    const y = here.flat(at.y)
    p.glow(x, y, 120, FIRE_INK[1], f, 8)
    p.glow(x, y, 62 - 24 * f, FIRE_INK[0], 0.5 + f, 6)
  }
}
