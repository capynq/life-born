import { blended, clamp } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { FRAME } from '../../ground/ground.constants'
import { NearScreen } from '../../near/nearScreen'
import type { View } from '../../view/groundView'

/* What of the ground is laid now: a little more than one sees, since the camera moves on before the next. */
export interface Part {
  c0: number
  c1: number
  r0: number
  r1: number
}

const BESIDE = 3
const TURNS = { one: 2, two: 4 }
const { w: W, h: H } = FRAME

/* The picture of the sleep, kept in the ground's own cells: every other row is laid anew in one frame and the rest in the next; every fourth one while two pictures lie over each other, which costs twice. */
export class Page {
  readonly px = new Uint32Array(W * H)
  /* Which rows of each `of` are due; -1 for all of them. */
  turn = -1
  of = TURNS.one
  readonly part: Part = { c0: 0, c1: 0, r0: 0, r1: 0 }

  /* Nothing of it can be used any more. */
  blot(): void {
    this.turn = -1
  }

  look(p: Screen, v: View, over: boolean): Part {
    const { part } = this
    this.of = over ? TURNS.two : TURNS.one
    this.turn = this.turn < 0 ? -1 : this.turn % this.of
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
    this.turn = (this.turn + 1) % this.of
    const left = Math.floor(v.cx - v.sx)
    const from = Math.max(0, -left)
    const to = Math.min(p.w, W - left)
    const part = Math.round(share * 256)
    if (p instanceof NearScreen && p.fine > 1) {
      this.within(p, { left, top: Math.floor(v.cy - v.sy), from, to }, part)
      return
    }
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
      for (let i = from; i < to; i++) {
        p.px32[j * p.w + i] = blended(p.px32[j * p.w + i], px[at + i], part)
      }
    }
  }

  /* The same on a sheet whose cells have more points. */
  private within({ px32, fine, wide, h }: NearScreen, { left, top, from, to }: { left: number; top: number; from: number; to: number }, part: number): void {
    const { px } = this
    for (let y = Math.max(0, -top) * fine; y < Math.min(h, H - top) * fine; y++) {
      const at = (top + Math.floor(y / fine)) * W + left
      for (let x = from * fine; x < to * fine; x++) {
        const o = y * wide + x
        px32[o] = blended(px32[o], px[at + Math.floor(x / fine)], part)
      }
    }
  }
}
