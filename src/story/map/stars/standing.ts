import { acrossOf, downOf, stands, type SkyView } from '../../sky/view'
import { SQUARES } from '../map.constants'
import type { Light } from './reach'
import type { Spot } from './room'

/* Where all that shines stands on the picture, sorted into squares: what is near a star is found without asking all the others. It is laid again only when the view has moved. */
export class Standing {
  readonly x: Float64Array
  readonly y: Float64Array
  /* Those on the picture or just off its edge, by their places in `all`. */
  readonly shown: number[] = []
  /* How often it was laid. */
  laid = 0
  private squares: number[][] = []
  private across = 1
  private readonly was: SkyView & { w: number; h: number } = { u: 0, v: 0, box: NaN, w: 0, h: 0 }

  constructor(readonly all: readonly Light[]) {
    this.x = new Float64Array(all.length)
    this.y = new Float64Array(all.length)
  }

  /* `view`: what the middle of the picture shows, seen from her star. */
  lay(view: SkyView, w: number, h: number): void {
    const { all, was, shown, x, y } = this
    if (stands(view, was) && was.w === w && was.h === h) {
      return
    }
    Object.assign(was, view, { w, h })
    this.laid++
    this.clear(w, h)
    for (let k = 0; k < all.length; k++) {
      x[k] = w / 2 + acrossOf(view, all[k].du)
      y[k] = h / 2 + downOf(view, all[k].dv)
      if (x[k] >= -SQUARES.edge && y[k] >= -SQUARES.edge && x[k] <= w + SQUARES.edge && y[k] <= h + SQUARES.edge) {
        shown.push(k)
        this.squares[this.square(y[k]) * this.across + this.square(x[k])].push(k)
      }
    }
  }

  /* What stands beside one of them, at most so far off to the sides and up or down, in cells from it. */
  near(of: number, wide: number, high: number): Spot[] {
    const { x, y, across, squares } = this
    const spots: Spot[] = []
    const right = Math.min(across - 1, this.square(x[of] + wide))
    const down = Math.min(squares.length / across - 1, this.square(y[of] + high))
    for (let j = Math.max(0, this.square(y[of] - high)); j <= down; j++) {
      for (let i = Math.max(0, this.square(x[of] - wide)); i <= right; i++) {
        for (const k of squares[j * across + i]) {
          const dx = x[k] - x[of]
          const dy = y[k] - y[of]
          if (k !== of && Math.abs(dx) <= wide && Math.abs(dy) <= high) {
            spots.push({ x: dx, y: dy })
          }
        }
      }
    }
    return spots
  }

  private square(cell: number): number {
    return Math.floor((cell + SQUARES.edge) / SQUARES.side)
  }

  private clear(w: number, h: number): void {
    this.shown.length = 0
    this.across = this.square(w + SQUARES.edge) + 1
    const many = this.across * (this.square(h + SQUARES.edge) + 1)
    if (this.squares.length !== many) {
      this.squares = Array.from({ length: many }, () => [])
      return
    }
    for (const square of this.squares) {
      square.length = 0
    }
  }
}
