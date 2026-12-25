import type { Screen } from '../../base/screen'
import { LAMP, SHEET } from '../look/look.constants'
import { FAR_SIZE } from '../berth.constants'
import type { Sheets } from './sheets'
import { MOUTH } from './view.constants'

interface Level { w: number; h: number; cells: Uint32Array }

/* So much of a cell has to be hull for it to hide a star. */
const SOLID = 0.34
/* It is halved so often until it is as small as one ever sees it. */
const DEEPEST = Math.floor(Math.log2(1 / FAR_SIZE.least))

/* So many cells of the smaller picture are made in one step. */
const AT_ONCE = 24000

/* Half as large: four cells become one, of the colour they have together. */
function* halving({ w, cells }: Level, out: Level): Generator<void> {
  for (let o = 0; o < out.cells.length; o++) {
    const i = o % out.w
    const k = ((o - i) / out.w) * 2 * w + i * 2
    out.cells[o] = together(cells[k], cells[k + 1], cells[k + w], cells[k + w + 1])
    if (o % AT_ONCE === AT_ONCE - 1) {
      yield
    }
  }
}

function together(p: number, q: number, u: number, v: number): number {
  const all = (p >>> 24) + (q >>> 24) + (u >>> 24) + (v >>> 24)
  if (all === 0) {
    return 0
  }
  return (((all / 4) << 24) | (inkOf(p, q, u, v, 16, all) << 16) | (inkOf(p, q, u, v, 8, all) << 8) | inkOf(p, q, u, v, 0, all)) >>> 0
}

/* One of the three colours at the bit `at`, each cell counting as much as there is of it. */
function inkOf(p: number, q: number, u: number, v: number, at: number, all: number): number {
  return (((p >>> at) & 255) * (p >>> 24) + ((q >>> at) & 255) * (q >>> 24) + ((u >>> at) & 255) * (u >>> 24) + ((v >>> at) & 255) * (v >>> 24)) / all
}

/* The station as one sees it from the ship: dark, small, and coming nearer without a seam until it stands there cell for cell. */
export class Faraway {
  private readonly levels: Level[] = []

  constructor(private readonly sheets: Sheets) {}

  get ready(): boolean {
    return this.sheets.ready && this.levels.length > DEEPEST
  }

  /* All its sizes, once the sheets are there. */
  *make(): Generator<void> {
    const { levels } = this
    levels.push({ w: SHEET.w, h: SHEET.h, cells: this.sheets.closed })
    while (levels.length <= DEEPEST) {
      const from = levels[levels.length - 1]
      const [w, h] = [from.w >> 1, from.h >> 1]
      const next = { w, h, cells: new Uint32Array(w * h) }
      yield* halving(from, next)
      levels.push(next)
      yield
    }
  }

  /* X, Y is where its middle stands, `g` how large it is, `a` how much of it one sees. */
  paint(s: Screen, X: number, Y: number, g: number, a: number): void {
    if (g < FAR_SIZE.least || X + (SHEET.left + SHEET.w) * g < 0 || X + SHEET.left * g > s.w || Y + (SHEET.top + SHEET.h) * g < 0 || Y + SHEET.top * g > s.h) {
      return
    }
    const deep = Math.max(0, Math.floor(Math.log2(1 / g)))
    this.lay(s, this.levels[deep], X + SHEET.left * g, Y + SHEET.top * g, g * 2 ** deep, a)
  }

  private lay(s: Screen, { w, h, cells }: Level, left: number, top: number, k: number, a: number): void {
    const [x0, x1] = [Math.max(0, Math.ceil(left - 0.5)), Math.min(s.w, left + w * k)]
    const y1 = Math.min(s.h, top + h * k)
    const whole = a >= 1
    for (let y = Math.max(0, Math.ceil(top - 0.5)); y < y1; y++) {
      const row = Math.min(h - 1, Math.floor((y + 0.5 - top) / k)) * w
      for (let x = x0; x < x1; x++) {
        const c = cells[row + Math.min(w - 1, Math.floor((x + 0.5 - left) / k))]
        if (c >>> 24 < 255 * SOLID) {
          continue
        }
        if (whole) {
          s.px32[y * s.w + x] = (c | 0xff000000) >>> 0
        } else {
          s.ink(x, y, [c & 255, (c >> 8) & 255, (c >> 16) & 255], a)
        }
      }
    }
  }

  /* From afar the lamp is a point that breathes. */
  lamp(s: Screen, X: number, Y: number, g: number, a: number, t: number, calm: boolean): void {
    const [x, y] = [X + MOUTH.x * g, Y + MOUTH.y * g]
    const b = a * (calm ? 0.9 : 0.72 + 0.28 * Math.sin(t * 1.7) * Math.sin(t * 0.63 + 1))
    s.glow(x, y, 4 + 26 * g, LAMP.c, 0.6 * b, 4)
    s.ink(x, y, [255, 226, 170], b)
  }
}
