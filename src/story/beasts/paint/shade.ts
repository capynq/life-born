import type { SunWay } from '../../land/ground/ground'
import { FORE } from '../../land/ground/ground.constants'
import { SLANT } from '../../land/near/figure/figure.constants'
import type { Place } from '../../land/near/figure/puppet'
import type { Box, Sheet } from '../../land/near/nearScreen'
import type { BeastBody } from '../body/beastBody'
import type { Kind } from '../body/kind'
import { CAST, DRAWN } from './paint.constants'

const { wide: WIDE, high: HIGH, low: LOW } = CAST

/* The shadow of a beast as it was last drawn: of each part where the sun throws it on the ground. */
export class Shade implements Sheet {
  w = 0
  h = 0
  cells = new Uint32Array(0)
  readonly box: Box = { i0: 0, j0: 0, i1: 0, j1: 0 }
  private fine = 1

  get left(): number {
    return -WIDE * this.fine
  }

  get top(): number {
    return -HIGH * this.fine
  }

  cast(fine: number, b: BeastBody, { built, shell }: Kind, sun: SunWay, ink: number): void {
    this.open(fine)
    const { hind, fore, long, thin, leg, nape, head } = built
    const { much } = b
    const on = ({ x, u, d }: Place): readonly [number, number] => [x - sun.x * u * DRAWN.x, d * SLANT - sun.y * u * DRAWN.y * FORE]
    const line = (a: Place, z: Place, ra: number, rb: number): void => this.line(on(a), on(z), ra * much, rb * much, ink)
    line(b.at(0, b.hips, -long), b.at(0, b.chest, long * 0.72), shell ? hind * 1.3 : hind, shell ? fore * 1.3 : fore)
    line(b.at(0, b.chest, long), b.face, nape, nape)
    line(b.face, b.face, head, head)
    for (const side of [-1, 1]) {
      line(b.at(side * hind * 0.6, 0, -long), b.at(side * hind * 0.6, Math.min(leg, b.hips), -long), thin, thin)
      line(b.at(side * fore * 0.55, 0, long * 0.72), b.at(side * fore * 0.55, Math.min(leg, b.chest), long * 0.72), thin, thin)
    }
  }

  private open(fine: number): void {
    const { box, w } = this
    for (let j = box.j0; j < box.j1; j++) {
      this.cells.fill(0, j * w + box.i0, j * w + box.i1)
    }
    this.fine = fine
    this.w = WIDE * 2 * fine
    this.h = (HIGH + LOW) * fine
    if (this.cells.length < this.w * this.h) {
      this.cells = new Uint32Array(this.w * this.h)
    }
    Object.assign(box, { i0: this.w, j0: this.h, i1: 0, j1: 0 })
  }

  private line([ax, ay]: readonly [number, number], [bx, by]: readonly [number, number], ra: number, rb: number, ink: number): void {
    const { fine, w, h, cells, box } = this
    const [x, y] = [bx - ax, (by - ay) / DRAWN.flat]
    const all = x * x + y * y || 1
    const r = Math.max(ra, rb)
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r + WIDE) * fine))
    const i1 = Math.min(w, Math.ceil((Math.max(ax, bx) + r + WIDE) * fine))
    const j0 = Math.max(0, Math.floor((Math.min(ay, by) - r * DRAWN.flat + HIGH) * fine))
    const j1 = Math.min(h, Math.ceil((Math.max(ay, by) + r * DRAWN.flat + HIGH) * fine))
    Object.assign(box, { i0: Math.min(box.i0, i0), j0: Math.min(box.j0, j0), i1: Math.max(box.i1, i1), j1: Math.max(box.j1, j1) })
    for (let j = j0; j < j1; j++) {
      const py = ((j + 0.5) / fine - HIGH - ay) / DRAWN.flat
      for (let i = i0; i < i1; i++) {
        const px = (i + 0.5) / fine - WIDE - ax
        const k = Math.min(1, Math.max(0, (px * x + py * y) / all))
        if ((px - x * k) ** 2 + (py - y * k) ** 2 < (ra + (rb - ra) * k) ** 2) {
          cells[j * w + i] = ink
        }
      }
    }
  }
}
