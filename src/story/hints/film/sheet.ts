import { blended, clamp } from '../../base/math'
import { Screen } from '../../base/screen'
import { EDGE, FRAME, PAPER, SHEET, STAGE } from './film.constants'

/* How many cells of a row the round corners take at each side. */
const cutOf = (j: number, h: number, r: number): number => {
  const d = r - Math.min(j, h - 1 - j)
  return d <= 0 ? 0 : r - Math.floor(Math.sqrt(r * r - d * d + r))
}

/* The small dark card everything drawn for him stands on: `w` wide, its corners round. */
export class Sheet {
  readonly s = new Screen()

  constructor() {
    this.s.size(SHEET.w, SHEET.h, false)
  }

  clear(): void {
    const { s } = this
    for (let j = 0; j < s.h; j++) {
      const cut = cutOf(j, s.h, SHEET.round)
      for (let i = cut; i < s.w - cut; i++) {
        const rim = j === 0 || j === s.h - 1 || i === cut || i === s.w - 1 - cut || i < cutOf(j - 1, s.h, SHEET.round) || i < cutOf(j + 1, s.h, SHEET.round) || s.w - 1 - i < cutOf(j - 1, s.h, SHEET.round) || s.w - 1 - i < cutOf(j + 1, s.h, SHEET.round)
        s.ink(i, j, rim ? EDGE : PAPER)
      }
    }
  }

  /* The picture of a stage goes into its place. */
  stage(from: Screen, x: number = STAGE.x, y: number = STAGE.y): void {
    const { s } = this
    for (let j = 0; j < from.h; j++) {
      const cut = cutOf(j, from.h, 2)
      for (let i = cut; i < from.w - cut; i++) {
        s.px32[(y + j) * s.w + x + i] = from.px32[j * from.w + i]
      }
    }
  }

  /* Its upper left corner at x0, y0; a small point shows what it is about. */
  lay(p: Screen, x0: number, y0: number, to: { x: number; y: number }, a: number): void {
    const { s } = this
    const share = Math.round(clamp(a) * FRAME.a * 256)
    for (let j = Math.max(0, -y0); j < s.h && y0 + j < p.h; j++) {
      const cut = cutOf(j, s.h, SHEET.round)
      for (let i = Math.max(cut, -x0); i < s.w - cut && x0 + i < p.w; i++) {
        const o = (y0 + j) * p.w + x0 + i
        p.px32[o] = blended(p.px32[o], s.px32[j * s.w + i], share)
      }
    }
    this.tail(p, x0, y0, to, clamp(a))
  }

  private tail(p: Screen, x0: number, y0: number, to: { x: number; y: number }, a: number): void {
    const { w, h } = this.s
    const up = to.y < y0
    if (!up && to.y < y0 + h) {
      const right = to.x > x0 + w / 2
      const y = Math.round(clamp(to.y, y0 + 10, y0 + h - 10))
      for (let k = 0; k < FRAME.tail; k++) {
        const e = FRAME.tail - 1 - k
        for (let j = -e; j <= e; j++) {
          p.ink(right ? x0 + w - 1 + k : x0 - k, y + j, Math.abs(j) === e ? EDGE : PAPER, a)
        }
      }
      return
    }
    const x = Math.round(clamp(to.x, x0 + 10, x0 + w - 10))
    for (let k = 0; k < FRAME.tail; k++) {
      const e = FRAME.tail - 1 - k
      for (let i = -e; i <= e; i++) {
        p.ink(x + i, up ? y0 - k : y0 + h - 1 + k, Math.abs(i) === e ? EDGE : PAPER, a)
      }
    }
  }
}
