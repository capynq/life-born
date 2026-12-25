import type { RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { EDGE } from './scan.constants'

/* A word as cells that are lit or not. */
interface Word {
  w: number
  h: number
  on: Uint8Array
}

const FONT = "16px 'Pixelify Sans'"
const SIZE = 16
const LIT = 127

/* The page's own pixel letters, laid into the picture. Until the font has come there are none. */
export class Letters {
  private readonly kept = new Map<string, Word>()
  private ready = false

  constructor() {
    if (typeof document !== 'undefined') {
      void document.fonts.load(FONT).then(() => {
        this.ready = true
      })
    }
  }

  private of(s: string): Word | null {
    const was = this.kept.get(s)
    if (was !== undefined || !this.ready) {
      return was ?? null
    }
    const made = cut(s)
    if (made !== null) {
      this.kept.set(s, made)
    }
    return made
  }

  wide(s: string): number {
    return this.of(s)?.w ?? 0
  }

  /* `show` 0 to 1 writes it from the left. */
  paint(p: Screen, s: string, x: number, y: number, c: RGB, show = 1): void {
    const q = this.of(s)
    if (q === null) {
      return
    }
    paintCells(p, x, y, { w: q.w, h: q.h, lit: (i, j) => i >= 0 && j >= 0 && i < q.w * show && j < q.h && q.on[j * q.w + i] === 1 }, c)
  }
}

/* Cells in one colour with a dark edge, so that they can be read on any ground. */
export function paintCells(p: Screen, x: number, y: number, { w, h, lit }: { w: number; h: number; lit: (i: number, j: number) => boolean }, c: RGB): void {
  const X = Math.round(x)
  const Y = Math.round(y)
  for (let j = -1; j <= h; j++) {
    for (let i = -1; i <= w; i++) {
      if (lit(i, j)) {
        p.ink(X + i, Y + j, c)
      } else if (lit(i - 1, j) || lit(i + 1, j) || lit(i, j - 1) || lit(i, j + 1)) {
        p.ink(X + i, Y + j, EDGE, 0.8)
      }
    }
  }
}

function cut(s: string): Word | null {
  const c = new OffscreenCanvas(s.length * SIZE + 4, SIZE + 8)
  const g = c.getContext('2d')
  if (g === null) {
    return null
  }
  g.font = FONT
  g.textBaseline = 'top'
  g.fillStyle = '#fff'
  g.fillText(s, 1, 3)
  const d = g.getImageData(0, 0, c.width, c.height).data
  const lit = (i: number, j: number): boolean => d[(j * c.width + i) * 4 + 3] > LIT
  let [x0, y0, x1, y1] = [c.width, c.height, 0, 0]
  for (let j = 0; j < c.height; j++) {
    for (let i = 0; i < c.width; i++) {
      if (lit(i, j)) {
        x0 = Math.min(x0, i)
        x1 = Math.max(x1, i)
        y0 = Math.min(y0, j)
        y1 = Math.max(y1, j)
      }
    }
  }
  const w = Math.max(1, x1 - x0 + 1)
  const h = Math.max(1, y1 - y0 + 1)
  return { w, h, on: Uint8Array.from({ length: w * h }, (_, k) => (lit(x0 + (k % w), y0 + Math.floor(k / w)) ? 1 : 0)) }
}
