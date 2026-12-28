import type { RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { SILL } from '../dash/dash.constants'
import { INK, SIGNS, type Sign } from '../hints/hints.constants'
import { rowsAt } from '../hints/keycap'
import { paintBack } from '../hints/paintHints'
import type { Cell, Here } from '../land/here'
import type { Near } from '../land/near/near'
import { roomAt } from '../view/clear'
import { AFAR } from './village.constants'

/* A small mark at the very edge of the picture: what is there out of sight, and the way to it. */
export class EdgeMark {
  /* Its middle on the sheet and in the picture, which way it points, and how much of it is seen. */
  readonly foot = { x: 0, y: 0 }
  readonly to = { x: 1, y: 0 }
  readonly on = { x: 0, y: 0 }
  share = 0
  /* How large a cell of the sheet is in the picture. */
  private z = 1

  constructor(protected readonly here: Here, private readonly sign: Sign) {}

  /* What is drawn on it, and how large its back is. */
  protected get look(): { rows: readonly string[]; c: RGB; size: number } {
    return { ...SIGNS[this.sign], size: 1 }
  }

  /* Puts it where the way to that place leaves the picture, clear of the keys above and of her sill. */
  protected place(at: Cell, near: Near, sill: number): void {
    const { here, foot, on, to } = this
    const { z, fx, fy, picture: { w, h } } = near
    const { side, corners } = AFAR
    const dx = near.across(here.x(at.col)) - w / 2
    const dy = near.down(here.flat(at.row)) - h / 2
    const far = Math.max(1, Math.hypot(dx, dy))
    const s = Math.min((w / 2 - side) / Math.max(1, Math.abs(dx)), (h / 2 - side - (dy < 0 ? 0 : SILL.high * sill)) / Math.max(1, Math.abs(dy)))
    on.x = Math.round(w / 2 + dx * s)
    on.y = Math.round(h / 2 + dy * s)
    on.y = Math.max(on.y, on.x < corners.left.w ? corners.left.h : on.x > w - corners.right.w ? corners.right.h : 0)
    on.y = Math.min(on.y, Math.round(roomAt({ w, h }, on.x, side, sill).foot))
    to.x = dx / far
    to.y = dy / far
    this.z = z
    foot.x = fx + on.x / z
    foot.y = fy + on.y / z
  }

  /* On the mark, in cells of the sheet. */
  hit(x: number, y: number): boolean {
    const { foot, share, z } = this
    return share > AFAR.seen && Math.max(Math.abs(x - foot.x), Math.abs(y - foot.y)) * z < AFAR.half
  }

  /* Straight onto the picture: its sign, and a tip that points the way. */
  paint(p: Screen): void {
    const { share, on, to } = this
    if (share <= 0.02) {
      return
    }
    const { rows, c, size } = this.look
    const { back, tip, a } = AFAR
    paintBack(p, on.x, on.y, back * size, back * size, share * a)
    const [x, y] = [on.x - Math.floor(rows[0].length / 2), on.y - Math.floor(rows.length / 2)]
    rowsAt(p, rows, x + 1, y + 1, INK.dark, share * a)
    rowsAt(p, rows, x, y, c, share * a)
    for (let k = 0; k < tip.long; k++) {
      for (let i = k + 1 - tip.long; i < tip.long - k; i++) {
        p.ink(Math.round(on.x + to.x * (tip.from * size + k) - to.y * i), Math.round(on.y + to.y * (tip.from * size + k) + to.x * i), c, share * a)
      }
    }
  }
}
