import type { Screen } from '../base/screen'
import { BACK, BOW, EMPTY, GOLD, GROWTHS } from './grow.constants'
import type { Sheet } from '../globes/globeClient'
import { TINY_OFTEN, STEEL } from '../glint/glint.constants'
import { gleamAt } from '../glint/glint'
import { rays } from '../paint/space'
import { paintFace } from '../land/view/face'
import type { Grown, Limb, Piece } from './grown'
import { paintMissing, paintPiece } from './paintPiece'

/* What a part still needs: a socket for each find, and one in the shape of its piece. */
export interface Sockets {
  all: number
  full: number
  piece: Piece
  /* The piece is there: worn, aboard or in his hands. */
  has: boolean
  /* The world its piece lies on, seen through the empty place. */
  world?(): Sheet | null
}

export function socketsOf(limb: Limb, grown: Grown, finds: number, borne: string | null): Sockets {
  const { finds: all, piece } = GROWTHS[limb]
  const worn = grown.has(limb)
  return { all, full: worn ? all : Math.min(all, finds), piece, has: worn || borne === piece || grown.pieces.includes(piece) }
}

function socket(p: Screen, x: number, y: number, full: boolean, hot: number, a: number): void {
  for (let j = -3; j <= 3; j++) {
    for (let i = -3; i <= 3; i++) {
      const d = Math.hypot(i, j)
      if (d < 3.4) {
        p.ink(x + i, y + j, d > 2.6 || (!full && d < 1.5) ? BACK : full ? GOLD : EMPTY, a * (d > 2.6 ? 0.8 : 1))
      }
    }
  }
  if (full) {
    p.ink(x - 1, y - 1, [255, 255, 240], a)
    p.glow(x, y, 6 + 8 * hot, GOLD, (0.3 + 0.7 * hot) * a, 4)
  }
}

/* On a bow under (x, y), `r` cells from it. `hot` 0 to 1 is how newly the last one was filled. */
export function paintBow(p: Screen, { all, full }: Sockets, at: { x: number; y: number; r: number }, a: number, hot = 0): void {
  const wide = Math.max(BOW.wide, ((all - 1) * BOW.least) / at.r)
  for (let k = 0; k < all; k++) {
    const b = Math.PI / 2 + wide * (0.5 - k / Math.max(1, all - 1))
    socket(p, Math.round(at.x + Math.cos(b) * at.r), Math.round(at.y + Math.sin(b) * at.r), k < full, k === full - 1 ? hot : 0, a)
  }
}

/* The piece itself, or the place it is missing from. */
export function paintPlaceOf(p: Screen, { piece, has, world }: Sockets, x: number, y: number, t: number, a: number): void {
  const [cx, cy] = [Math.round(x), Math.round(y)]
  if (has) {
    paintPiece(p, piece, cx, cy, t)
  } else {
    const sheet = a > 0.5 ? (world?.() ?? null) : null
    paintMissing(p, piece, cx, cy, GOLD, a * (0.7 + 0.3 * Math.sin(t * 3)))
    if (sheet !== null) {
      paintFace(p, sheet, cx + 0.5, cy + 0.5, sheet.r, 1)
      const gleam = gleamAt(t * TINY_OFTEN)
      rays(p, cx + 1, cy - 1, Math.round(3 * gleam), STEEL, gleam)
    }
  }
}
