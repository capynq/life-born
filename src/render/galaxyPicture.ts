import type { GalaxyBaker } from './galaxyBake'
import { drawCore } from './galaxyCore'
import { PICTURE, TIDE } from './galaxyForm.constants'
import type { FormTrack } from './galaxyFormTrack'
import { Framebuffer } from './framebuffer'
import { GalaxyPainter, TidePainter } from './galaxyPainter'
import { layStamp } from './galaxyStamp'
import { PALETTE_RGB } from './palette'

/* A galaxy the page can show a picture of: its painted form, and the sprites every picture of it is cut from. */
export interface GalaxyModel {
  form: FormTrack
  baker: GalaxyBaker
}

const EMPTY = 0

/* A square picture of a galaxy as the map paints it, at any size: the same arms, colours, tides and turn. Painted again only when something of it has moved by about a pixel. */
export class GalaxyPicture {
  private readonly fb: Framebuffer
  private readonly painter = new GalaxyPainter()
  private readonly tide = new TidePainter()
  private form: FormTrack | null = null
  private merge = 0
  private lit = 0

  constructor(private readonly side: number) {
    this.fb = new Framebuffer(side, side)
  }

  /* Paints into `px` (RGBA) and returns whether anything changed. */
  paint(model: GalaxyModel, px: Uint8ClampedArray): boolean {
    const { form, baker } = model
    const R = this.side * PICTURE.reach
    const pull = Math.round(form.merge * 20) / 20
    const lit = Math.round(form.feed * 20 + form.jet * 100)
    const moved = this.painter.paint(baker, form, R, 1) > 0
    if (!moved && this.form === form && pull === this.merge && lit === this.lit) {
      return false
    }
    this.form = form
    this.merge = pull
    this.lit = lit
    const { fb, side } = this
    const mid = side / 2
    fb.clear(EMPTY)
    if (pull > TIDE.shown) {
      this.tide.paint(baker, form, R, pull)
      if (this.tide.shown) {
        layStamp(fb, this.tide.stamp, mid, mid)
      }
    }
    layStamp(fb, this.painter.stamp, mid, mid)
    drawCore(fb, mid, mid, R, form.feed, form.jet, form.axis, 1)
    for (let o = 0; o < side * side; o++) {
      const c = fb.pixels[o]
      px[4 * o] = PALETTE_RGB[3 * c]
      px[4 * o + 1] = PALETTE_RGB[3 * c + 1]
      px[4 * o + 2] = PALETTE_RGB[3 * c + 2]
      px[4 * o + 3] = c === EMPTY ? 0 : 255
    }
    return true
  }
}
