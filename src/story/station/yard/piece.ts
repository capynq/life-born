import { Screen } from '../../base/screen'
import { falls, learns, shine, type Lamp } from '../look/lights'
import { Plate, type Frame } from '../look/plate'
import type { Spot } from '../plans/plan'
import type { Shape } from '../view/faraway'
import { DARK } from '../view/view.constants'

/* It is painted in tiles, so that a little more of it is only a few of them. */
export const TILE = { w: 94, h: 92 } as const

export const tilesOf = ({ left, top, w, h }: Frame): Frame[] => Array.from({ length: Math.ceil(h / TILE.h) }, (_, j) => j * TILE.h)
  .flatMap((y) => Array.from({ length: Math.ceil(w / TILE.w) }, (_, i) => ({ left: left + i * TILE.w, top: top + y, w: Math.min(TILE.w, w - i * TILE.w), h: Math.min(TILE.h, h - y) })))

export const meet = (a: Frame, b: Frame): boolean => a.left < b.left + b.w && b.left < a.left + a.w && a.top < b.top + b.h && b.top < a.top + a.h

/* One tile of something, with her star and the lamps on it. */
export function* painted(box: Frame, sun: Spot, lamps: readonly Lamp[], lay: (p: Plate) => Generator<void>): Generator<void, { p: Plate; cells: Uint32Array }> {
  const p = new Plate(box)
  yield* lay(p)
  yield
  yield* p.baking({ sunny: 1, dark: () => DARK.hull, sun })
  const { left, top, w, h } = box
  const s = new Screen()
  s.size(w, h, false)
  s.px32.set(p.lit)
  for (const lamp of lamps) {
    if (falls(p, lamp)) {
      yield* learns(lamp.r)
      shine(s, p, -left, -top, lamp)
      yield
    }
  }
  return { p, cells: s.px32 }
}

/* Something of the yard that moves: painted once for itself. */
export class Piece implements Shape {
  readonly closed: Uint32Array
  ready = false

  constructor(readonly plan: { box: Frame }) {
    this.closed = new Uint32Array(plan.box.w * plan.box.h)
  }

  *make(sun: Spot, lamps: readonly Lamp[], lay: (p: Plate) => Generator<void>): Generator<void> {
    const { box } = this.plan
    for (const tile of tilesOf(box)) {
      const { cells } = yield* painted(tile, sun, lamps, lay)
      for (let j = 0; j < tile.h; j++) {
        this.closed.set(cells.subarray(j * tile.w, (j + 1) * tile.w), (tile.top - box.top + j) * box.w + tile.left - box.left)
      }
    }
    this.ready = true
  }

  /* Cell for cell. */
  lay(s: Screen, X: number, Y: number): void {
    layCells(s, this.closed, this.plan.box, X, Y)
  }
}

/* Painted cells on the picture; X, Y is where their own middle stands there. */
export function layCells(s: Screen, cells: Uint32Array, box: Frame, X: number, Y: number): void {
  const [L, T] = [X + box.left, Y + box.top]
  const [x0, x1] = [Math.max(0, L), Math.min(s.w, L + box.w)]
  for (let j = Math.max(0, T); j < Math.min(s.h, T + box.h); j++) {
    let o = (j - T) * box.w + x0 - L
    let t = j * s.w + x0
    for (let i = x0; i < x1; i++, o++, t++) {
      const c = cells[o]
      if (c !== 0) {
        s.px32[t] = c
      }
    }
  }
}
