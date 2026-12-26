import { bayer, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { GLEAM_R, paintGleam } from '../yonder/paint/paintGleam'
import type { Piece } from './grown'
import { nearLens } from './nearLens'

const BRASS: readonly RGB[] = [[92, 58, 40], [188, 132, 70], [255, 220, 140]]
const DEEP: readonly RGB[] = [[22, 52, 92], [44, 120, 158], [116, 214, 222], [224, 255, 250]]
const RIM: RGB = [22, 12, 20]
const SHINE: RGB = [130, 236, 232]
const R = 6

/* The old ship's lens: a brass ring with two lugs, and thick glass that still holds light. */
function lens(p: Screen, x: number, y: number, t: number): void {
  p.glow(x, y, 15, SHINE, 0.38 + 0.14 * Math.sin(t * 2.2), 5)
  if (p.fine > 1) {
    nearLens(p, x, y, R, { brass: BRASS, deep: DEEP, rim: RIM })
    return
  }
  for (let j = -R - 1; j <= R + 1; j++) {
    for (let i = -R - 2; i <= R + 2; i++) {
      const d = Math.hypot(i, j)
      const lug = Math.abs(j) < 2 && Math.abs(i) <= R + 1
      if (d <= R - 1.6) {
        const k = (i + j) / (R * 2) + 0.45 + bayer(i + 8, j + 8) * 0.2
        p.ink(x + i, y + j, DEEP[k < 0.25 ? 2 : k < 0.6 ? 1 : 0])
      } else if (d <= R + 0.3 || lug) {
        p.ink(x + i, y + j, BRASS[i + j < -3 ? 2 : i + j < 5 ? 1 : 0])
      } else if (d <= R + 1.4 || (Math.abs(j) < 3 && Math.abs(i) <= R + 2)) {
        p.ink(x + i, y + j, RIM, 0.75)
      }
    }
  }
  p.ink(x - 2, y - 2, DEEP[3])
  p.ink(x - 1, y - 3, DEEP[3])
  p.ink(x - 3, y - 1, DEEP[3], 0.7)
  p.ink(x + 2, y + 2, DEEP[2], 0.8)
}

/* How each looks, and the radius of its outline in a socket. */
const LOOKS: Record<Piece, { paint: (p: Screen, x: number, y: number, t: number) => void; r: number }> = { lens: { paint: lens, r: R }, gleam: { paint: paintGleam, r: GLEAM_R } }

export const paintPiece = (p: Screen, piece: Piece, x: number, y: number, t: number): void => LOOKS[piece].paint(p, x, y, t)

/* The place it is missing from, in its own shape. */
export function paintMissing(p: Screen, piece: Piece, x: number, y: number, c: RGB, a: number): void {
  const { r } = LOOKS[piece]
  const n = Math.round(r * 6.3)
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      if (Math.hypot(i, j) <= r) {
        p.ink(x + i, y + j, RIM, 0.6 * a)
      }
    }
  }
  for (let k = 0; k < n; k++) {
    const b = (k / n) * Math.PI * 2
    if (k % 5 < 3) {
      p.ink(Math.round(x + Math.cos(b) * r), Math.round(y + Math.sin(b) * r), c, a)
    }
  }
  p.ink(x - r - 1, y, c, a)
  p.ink(x + r + 1, y, c, a)
}
