import { Screen } from '../base/screen'
import { CELLS_HIGH, CELLS_WIDE } from './play.constants'

/* Story's own canvas over the page, and the picture in cells that goes on it. */
export class Stage {
  readonly canvas = document.createElement('canvas')
  readonly screen = new Screen()
  private readonly ink: CanvasRenderingContext2D
  private pixels = 1

  constructor() {
    this.canvas.className = 'story'
    const ink = this.canvas.getContext('2d', { alpha: false })
    if (ink === null) {
      throw new Error('Story needs a 2d canvas')
    }
    this.ink = ink
    document.body.append(this.canvas)
    this.fit()
  }

  readonly cell = (): number => this.pixels

  /* True when the picture has another size now. */
  fit(): boolean {
    const cell = Math.max(1, Math.ceil(innerHeight / CELLS_HIGH), Math.ceil(innerWidth / CELLS_WIDE))
    const w = Math.ceil(innerWidth / cell)
    const h = Math.ceil(innerHeight / cell)
    if (cell === this.pixels && w === this.screen.w && h === this.screen.h) {
      return false
    }
    this.pixels = cell
    this.screen.size(w, h)
    this.canvas.width = w
    this.canvas.height = h
    this.canvas.style.width = `${w * cell}px`
    this.canvas.style.height = `${h * cell}px`
    return true
  }

  show(): void {
    if (this.screen.image !== null) {
      this.ink.putImageData(this.screen.image, 0, 0)
    }
  }
}
