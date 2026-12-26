import { bayer, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { nearLump, nearMote } from './nearStones'

export const GLEAM_R = 6
const STONE: readonly RGB[] = [[58, 38, 92], [112, 80, 164], [178, 146, 226], [244, 232, 255]]
const HALO: RGB = [196, 160, 255]
const RIM: RGB = [20, 12, 34]
/* Its outline, the width of each row from the top. */
const ROWS = [1, 2, 4, 5, 6, 6, 6, 5, 5, 4, 3, 1] as const
const MOTES = 5

/* How far along her it sits once it is welded on, in half lengths. */
export const HEART_AT = -0.34

/* A lump that has too little weight: it floats a little over what it lies on, turns its light about, and motes go up from it. */
export function paintGleam(p: Screen, x: number, y: number, t: number): void {
  const near = p.fine > 1
  const sway = Math.sin(t * 1.7) * 1.5
  const up = y - 3 - (near ? sway : Math.round(sway))
  const beat = 0.5 + 0.5 * Math.sin(t * 2.3)
  p.glow(x, up, 24, HALO, 0.34 + 0.16 * beat, 6)
  if (near) {
    nearLump(p, x, up, ROWS, STONE, t)
    motes(x, up, t, (X, Y, a) => nearMote(p, X, Y, 0.8, HALO, a))
    return
  }
  ROWS.forEach((w, j) => {
    const Y = up - 6 + j
    for (let i = -w - 1; i <= w + 1; i++) {
      if (Math.abs(i) > w) {
        p.ink(x + i, Y, RIM, 0.8)
        continue
      }
      const face = i < -w * 0.35 ? 1 : i < w * 0.3 ? 2 : 0
      const lit = Math.sin(t * 1.3 + face * 2.1 - j * 0.35) * 0.9 + bayer(i + 8, j + 8) * 0.7
      p.ink(x + i, Y, STONE[Math.max(0, Math.min(3, face + (lit > 0.95 ? 1 : lit < -0.6 ? -1 : 0)))])
    }
  })
  p.ink(x - 2, up - 3, STONE[3])
  p.ink(x - 1, up - 4, STONE[3], 0.8)
  motes(x, up, t, (X, Y, a) => p.add(Math.round(X), Math.round(Y), ...HALO, a))
}

function motes(x: number, y: number, t: number, each: (x: number, y: number, a: number) => void): void {
  for (let k = 0; k < MOTES; k++) {
    const f = (t * 0.42 + k / MOTES) % 1
    each(x + Math.sin(k * 2.4 + t) * 7, y + 4 - f * 24, Math.sin(f * Math.PI) * 0.9)
  }
}

/* Welded to her it glows in her back, slow as a breath. */
export function paintHeart(p: Screen, x: number, y: number, r: number, a: number, t: number): void {
  const beat = 0.5 + 0.5 * Math.sin(t * 1.5)
  p.glow(x, y, r * 4 + 3 + beat * 2, HALO, (0.45 + 0.35 * beat) * a, 5)
  if (r >= 1.5) {
    p.disc(x, y, r + 0.5, STONE[1], a)
    p.disc(x, y, r - 0.7, STONE[2], a)
  }
  p.ink(Math.round(x), Math.round(y), STONE[3], a)
}
