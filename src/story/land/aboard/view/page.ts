import { BAYER, clamp } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { FRAME } from '../../ground/ground.constants'
import type { View } from '../../view/groundView'

/* What of the ground is laid now: a little more than one sees, since the camera moves on before the next. */
export interface Part {
  c0: number
  c1: number
  r0: number
  r1: number
}

const BESIDE = 3
const { w: W, h: H } = FRAME

/* The picture of the sleep, kept in the ground's own cells: every other row is laid anew in one frame and the rest in the next. */
export class Page {
  readonly px = new Uint32Array(W * H)
  /* The rows that are due: 0 the even ones, 1 the odd ones, -1 all of them. */
  turn = -1
  readonly part: Part = { c0: 0, c1: 0, r0: 0, r1: 0 }

  /* Nothing of it can be used any more. */
  blot(): void {
    this.turn = -1
  }

  look(p: Screen, v: View): Part {
    const { part } = this
    const left = Math.floor(v.cx - v.sx)
    const top = Math.floor(v.cy - v.sy)
    part.c0 = clamp(left - BESIDE, 0, W)
    part.c1 = clamp(left + p.w + BESIDE, 0, W)
    part.r0 = clamp(top - BESIDE, 0, H)
    part.r1 = clamp(top + p.h + BESIDE, 0, H)
    return part
  }

  /* Lays it over the picture; `share` below 1 lets what is there come through. */
  over(p: Screen, v: View, share: number): void {
    const { px } = this
    this.turn = this.turn === 0 ? 1 : 0
    const left = Math.floor(v.cx - v.sx)
    const from = Math.max(0, -left)
    const to = Math.min(p.w, W - left)
    for (let j = 0; j < p.h; j++) {
      const row = Math.floor(v.cy + j - v.sy)
      if (row < 0 || row >= H || to <= from) {
        continue
      }
      const at = row * W + left
      if (share >= 1) {
        p.px32.set(px.subarray(at + from, at + to), j * p.w + from)
        continue
      }
      const by = (row & 3) << 2
      for (let i = from; i < to; i++) {
        if (BAYER[by | ((left + i) & 3)] < share) {
          p.px32[j * p.w + i] = px[at + i]
        }
      }
    }
  }
}
