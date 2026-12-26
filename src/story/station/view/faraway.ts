import { packed } from '../../base/math'
import type { Screen } from '../../base/screen'
import { LAMP } from '../look/look.constants'
import { FAR_SIZE } from '../berth.constants'
import type { Frame } from '../look/plate'

/* What it is made from: the painted cells of something, and its box. */
export interface Shape { readonly plan: { box: Frame }; readonly closed: Uint32Array; readonly ready: boolean }

interface Level { w: number; h: number; cells: Uint32Array }

/* So much of a cell has to be hull for it to hide a star. */
const SOLID = 0.34
/* It is halved so often until it is as small as one ever sees it. */
const DEEPEST = Math.floor(Math.log2(1 / FAR_SIZE.least))

/* Wider than this it has no room in the picture, and she comes to rest at a third of it. */
const WIDE = 1000

/* So many cells of the smaller picture are made in one step. */
const AT_ONCE = 24000

/* Half as large: four cells become one, of the colour they have together. */
function* halving({ w, cells }: Level, out: Level): Generator<void> {
  const rows = Math.max(1, Math.floor(AT_ONCE / out.w))
  for (let j = 0; j < out.h; j++) {
    halveRow(cells, w, out, j, 0, out.w)
    if (j % rows === rows - 1) {
      yield
    }
  }
}

function halveRow(cells: Uint32Array, w: number, out: Level, j: number, from: number, to: number): void {
  for (let i = from; i < to; i++) {
    const k = j * 2 * w + i * 2
    out.cells[j * out.w + i] = together(cells[k], cells[k + 1], cells[k + w], cells[k + w + 1])
  }
}

/* A third as large: nine cells become one. */
function thirdRow(cells: Uint32Array, w: number, out: Level, j: number, from: number, to: number): void {
  for (let i = from; i < to; i++) {
    let [r, g, b, n] = [0, 0, 0, 0]
    for (let k = 0; k < 9; k++) {
      const c = cells[(j * 3 + Math.floor(k / 3)) * w + i * 3 + (k % 3)]
      if (c !== 0) {
        r += c & 255
        g += (c >> 8) & 255
        b += (c >> 16) & 255
        n++
      }
    }
    out.cells[j * out.w + i] = n < 3 ? 0 : packed(r / n, g / n, b / n)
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
  /* A great one rests at a third of its size: that one is made for itself. */
  private third: Level | null = null

  /* `rests`: it is seen at a third of its size for long. */
  constructor(private readonly sheets: Shape, private readonly rests = sheets.plan.box.w > WIDE) {}

  get ready(): boolean {
    return this.sheets.ready && this.levels.length > DEEPEST && (this.third !== null || !this.rests)
  }

  /* All its sizes, once the sheets are there. */
  *make(): Generator<void> {
    const { levels, sheets: { plan: { box } } } = this
    levels.push({ w: box.w, h: box.h, cells: this.sheets.closed })
    while (levels.length <= DEEPEST) {
      const from = levels[levels.length - 1]
      const [w, h] = [from.w >> 1, from.h >> 1]
      const next = { w, h, cells: new Uint32Array(w * h) }
      yield* halving(from, next)
      levels.push(next)
      yield
    }
    if (this.rests) {
      yield* this.thirds({ w: Math.floor(box.w / 3), h: Math.floor(box.h / 3) })
    }
  }

  private *thirds({ w, h }: { w: number; h: number }): Generator<void> {
    const out = { w, h, cells: new Uint32Array(w * h) }
    for (let j = 0; j < h; j++) {
      thirdRow(this.sheets.closed, this.levels[0].w, out, j, 0, w)
      if (j % 16 === 15) {
        yield
      }
    }
    this.third = out
  }

  /* A piece of it has become another one: the same piece of every size. */
  renew({ left, top, w, h }: Frame): void {
    const { levels, third, sheets: { plan: { box } } } = this
    const [x0, y0] = [left - box.left, top - box.top]
    for (let n = 1; n < levels.length; n++) {
      const [out, k] = [levels[n], 2 ** n]
      for (let j = Math.floor(y0 / k); j < Math.min(out.h, Math.ceil((y0 + h) / k)); j++) {
        halveRow(levels[n - 1].cells, levels[n - 1].w, out, j, Math.floor(x0 / k), Math.min(out.w, Math.ceil((x0 + w) / k)))
      }
    }
    if (third !== null) {
      for (let j = Math.floor(y0 / 3); j < Math.min(third.h, Math.ceil((y0 + h) / 3)); j++) {
        thirdRow(levels[0].cells, levels[0].w, third, j, Math.floor(x0 / 3), Math.min(third.w, Math.ceil((x0 + w) / 3)))
      }
    }
  }

  /* All of it as another one has it. */
  become({ levels, third }: Faraway): void {
    this.levels.forEach((k, n) => {
      if (n > 0) {
        k.cells.set(levels[n].cells)
      }
    })
    if (this.third !== null && third !== null) {
      this.third.cells.set(third.cells)
    }
  }

  /* X, Y is where its middle stands, `g` how large it is, `a` how much of it one sees. */
  paint(s: Screen, X: number, Y: number, g: number, a: number): void {
    const { left, top, w, h } = this.sheets.plan.box
    if (g < FAR_SIZE.least || X + (left + w) * g < 0 || X + left * g > s.w || Y + (top + h) * g < 0 || Y + top * g > s.h) {
      return
    }
    if (this.third !== null && Math.abs(g * 3 - 1) < 1e-6) {
      this.lay(s, this.third, X + left * g, Y + top * g, 1, a)
      return
    }
    const deep = Math.max(0, Math.floor(Math.log2(1 / g)))
    this.lay(s, this.levels[deep], X + left * g, Y + top * g, g * 2 ** deep, a)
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
  lamp(s: Screen, X: number, Y: number, g: number, a: number, { t, calm, at }: { t: number; calm: boolean; at: { x: number; y: number } }): void {
    const [x, y] = [X + at.x * g, Y + at.y * g]
    const b = a * (calm ? 0.9 : 0.72 + 0.28 * Math.sin(t * 1.7) * Math.sin(t * 0.63 + 1))
    s.glow(x, y, 4 + 26 * g, LAMP.c, 0.6 * b, 4)
    s.ink(x, y, [255, 226, 170], b)
  }
}
