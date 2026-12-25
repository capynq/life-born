import { Starfield } from '../background'
import { bangTiles } from '../bang/bangTiles'
import { drawSingularityPoint } from '../bang/singularity'
import { Bloom } from '../bloom'
import { Camera } from '../camera'
import { bayer } from '../dither'
import { Framebuffer } from '../framebuffer'
import { Presenter } from '../present'
import type { ScenePose } from './menuTypes'

const BLOOM_FACTOR = 4

/* A window of the stage in art pixels. */
export interface StageRect {
  x: number
  y: number
  w: number
  h: number
}

/* One card as this frame shows it: `shown` 0 to 1 lets it come and go through the dither. */
export interface StagePicture {
  rect: StageRect
  wake: number
  shown: number
  draw: (fb: Framebuffer, pose: ScenePose) => void
}

/* The far sky of the universe that would come next, with a living picture in the window of each card. */
export class MenuStage {
  private readonly presenter: Presenter
  private readonly fb = new Framebuffer(1, 1)
  private readonly side = new Framebuffer(1, 1)
  private readonly bloom = new Bloom(BLOOM_FACTOR)
  private readonly sky: Starfield
  private readonly still = new Camera()

  constructor(canvas: HTMLCanvasElement, seed: number) {
    this.presenter = new Presenter(canvas)
    this.sky = new Starfield(seed)
  }

  get width(): number {
    return this.fb.width
  }

  get height(): number {
    return this.fb.height
  }

  resize(cssWidth: number, cssHeight: number): void {
    const { artW, artH } = this.presenter.resize(cssWidth, cssHeight)
    this.fb.resize(artW, artH)
    this.side.resize(artW, artH)
  }

  /* `gather` 1 to 0 lets the waiting Singularity open in the middle; null leaves it out. */
  paint(pictures: readonly StagePicture[], time: number, gather: number | null, calm: boolean): void {
    const { fb } = this
    fb.clear(0)
    this.sky.draw(fb, this.still, time)
    for (const picture of pictures) {
      if (picture.shown > 0 && picture.rect.w > 0 && picture.rect.h > 0) {
        this.paintOne(picture, time)
      }
    }
    if (gather !== null) {
      const x = fb.width / 2
      const y = fb.height / 2
      drawSingularityPoint(fb, { x, y, t: time, hover: 0, toX: x, toY: y, gather, calm }, bangTiles.smooth)
    }
    this.bloom.process(fb, 1)
    this.presenter.present(fb, this.bloom)
  }

  /* One picture over the whole view, with no card about it. */
  whole(draw: (fb: Framebuffer) => void): void {
    const { fb } = this
    fb.clear(0)
    draw(fb)
    this.bloom.process(fb, 1)
    this.presenter.present(fb, this.bloom)
  }

  private paintOne({ rect, wake, shown, draw }: StagePicture, time: number): void {
    const { fb, side } = this
    const x0 = Math.max(0, rect.x)
    const y0 = Math.max(0, rect.y)
    const x1 = Math.min(fb.width, rect.x + rect.w)
    const y1 = Math.min(fb.height, rect.y + rect.h)
    side.clear(0)
    for (let y = y0; y < y1; y++) {
      side.pixels.set(fb.pixels.subarray(y * fb.width + x0, y * fb.width + x1), y * fb.width + x0)
    }
    draw(side, { cx: rect.x + rect.w / 2, cy: rect.y + rect.h / 2, w: rect.w, h: rect.h, time, wake })
    for (let y = y0; y < y1; y++) {
      const from = y * fb.width + x0
      const to = y * fb.width + x1
      if (shown >= 1) {
        fb.pixels.set(side.pixels.subarray(from, to), from)
        fb.emissive.set(side.emissive.subarray(from * 3, to * 3), from * 3)
        continue
      }
      for (let o = from; o < to; o++) {
        if (shown > bayer(o - y * fb.width, y)) {
          fb.pixels[o] = side.pixels[o]
          fb.emissive.set(side.emissive.subarray(o * 3, o * 3 + 3), o * 3)
        }
      }
    }
  }
}
