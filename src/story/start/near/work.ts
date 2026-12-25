import type { Piece } from './body'
import { sheet, type Mesh } from './mesh'
import { blank, paintSkin } from './skin'

/* So many lines of a skin are painted in one step. */
const LINES = 24

/* One piece at work: its skin a few lines a step, then its mesh. */
export class Work {
  private readonly skin
  private readonly row
  private at = 0

  constructor(private readonly piece: Piece) {
    this.skin = blank(...piece.skin)
    this.row = new Float32Array(this.skin.w)
  }

  step(): Mesh | null {
    const { f, mesh, from, paint, hollow } = this.piece
    paintSkin(this.skin, f, paint, this.row, this.at, this.at + LINES)
    this.at += LINES
    return this.at < this.skin.h ? null : sheet(f, mesh[0], mesh[1], from, this.skin, hollow)
  }
}
