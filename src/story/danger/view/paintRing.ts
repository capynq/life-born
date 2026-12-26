import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import { BURST, FIRE_INK, GUST } from '../danger.constants'

const RING = { from: 14, thick: 20, far: 190 } as const
const PALE: RGB = [255, 224, 176]

/* The blast as it runs out over the ground, a pale rim with grass laid flat behind it. */
export function paintRing(p: Screen, here: Here, at: Cell, age: number): void {
  const x = here.x(at.col)
  const y = here.y(at.row, at.col)
  const r = RING.from + age * GUST.pace
  const much = 1 - r / RING.far
  if (much <= 0) {
    return
  }
  const fades = 0.5 * much + 0.1
  const lit = (X: number, Y: number, grain: number): number => {
    const f = (Math.hypot(X - x, (Y - y) / FORE) - r + RING.thick) / RING.thick
    return f > 0 && f <= 1 && f * f * much * 1.3 > grain ? fades : 0
  }
  /* Row by row only where the rim is. */
  for (let j = Math.max(0, Math.floor(y - r * FORE)); j <= Math.min(p.h - 1, y + r * FORE + 1); j++) {
    const v = Math.max(0, Math.abs(j - y) - 0.5) / FORE
    const far = (Math.abs(j - y) + 0.5) / FORE
    const out = Math.sqrt(Math.max(0, r * r - v * v)) + 1
    const inner = Math.sqrt(Math.max(0, (r - RING.thick) ** 2 - far * far)) * (far < r - RING.thick ? 1 : 0)
    if (inner < 1) {
      p.shed(x - out, j, x + out, j, PALE, lit)
    } else {
      p.shed(x - out, j, x - inner, j, PALE, lit)
      p.shed(Math.floor(x + inner), j, x + out, j, PALE, lit)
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
