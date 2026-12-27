import { Layer } from '../../land/near/layer'
import type { Box, Sheet } from '../../land/near/nearScreen'
import { BRIM } from './paint.constants'

const layer = new Layer()

/* Drawings of whole cells, one over the other, without their stairs: kept in points, so that they are rounded off once and not in every frame. */
export class Print implements Sheet {
  w = 0
  h = 0
  cells = new Uint32Array(0)
  readonly box: Box = { i0: 0, j0: 0, i1: 0, j1: 0 }
  /* Its corner from the place it stands at, in points. */
  left = 0
  top = 0

  /* Each sheet with its corner in cells from that place. */
  of(fine: number, sheets: readonly { sheet: Sheet; left: number; top: number }[]): void {
    const real = sheets.filter(({ sheet: { box } }) => box !== undefined && box.i1 > box.i0 && box.j1 > box.j0)
    const edge = (pick: (box: Box, left: number, top: number) => number, most: (...all: number[]) => number): number => most(...real.map((k) => pick(k.sheet.box!, k.left, k.top)))
    const [x, y] = real.length === 0 ? [0, 0] : [edge((b, l) => b.i0 + l, Math.min) - BRIM, edge((b, _, t) => b.j0 + t, Math.min) - BRIM]
    const [wide, high] = real.length === 0 ? [1, 1] : [edge((b, l) => b.i1 + l, Math.max) + BRIM - x, edge((b, _, t) => b.j1 + t, Math.max) + BRIM - y]
    this.open(wide * fine, high * fine)
    this.left = x * fine
    this.top = y * fine
    layer.size(wide, high)
    real.forEach(({ sheet, left, top }) => lay(sheet, left - x, top - y))
    if (!layer.isEmpty) {
      layer.lay(fine, 0, 0, (i, j, w, h, ink, a) => this.fill(i, j, w, h, ((Math.round(a * 255) << 24) | (ink & 0xffffff)) >>> 0))
    }
  }

  private open(w: number, h: number): void {
    this.w = w
    this.h = h
    if (this.cells.length < w * h) {
      this.cells = new Uint32Array(Math.ceil(w * h * 1.3))
    } else {
      this.cells.fill(0, 0, w * h)
    }
    Object.assign(this.box, { i0: 0, j0: 0, i1: w, j1: h })
  }

  private fill(i: number, j: number, w: number, h: number, ink: number): void {
    for (let y = Math.max(0, j); y < Math.min(this.h, j + h); y++) {
      this.cells.fill(ink, y * this.w + Math.max(0, i), y * this.w + Math.min(this.w, i + w))
    }
  }
}

function lay({ w, cells, box }: Sheet, x: number, y: number): void {
  for (let j = box!.j0; j < box!.j1; j++) {
    for (let i = box!.i0; i < box!.i1; i++) {
      const c = cells[j * w + i]
      if (c !== 0) {
        layer.put(x + i, y + j, c & 255, (c >>> 8) & 255, (c >>> 16) & 255, (c >>> 24) / 255)
      }
    }
  }
}
