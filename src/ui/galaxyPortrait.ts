import { GalaxyPicture, type GalaxyModel } from '../render/galaxyPicture'
import { artCanvas } from './artUnit'

/* A picture of a galaxy in the HUD, the card's portrait or a finder's row (LB-134): the galaxy as the map paints it, in the frame every picture of its size has. It is painted again only when the map's own would be. */
export class GalaxyPortrait {
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D | null
  private readonly image: ImageData | null
  private readonly picture: GalaxyPicture

  /* `keepsPlace`: a picture with nothing to show leaves its place empty instead of giving it up, as a column of rows needs. */
  constructor(art: number, className: string, label: string, private readonly keepsPlace = false) {
    this.canvas = document.createElement('canvas')
    this.canvas.className = className
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', label)
    artCanvas(this.canvas, art)
    this.ctx = this.canvas.getContext('2d')
    this.image = this.ctx?.createImageData(art, art) ?? null
    this.picture = new GalaxyPicture(art)
    this.canvas.addEventListener('contextrestored', () => this.image !== null && this.ctx?.putImageData(this.image, 0, 0))
  }

  show(model: GalaxyModel | null): void {
    if (this.keepsPlace) {
      this.canvas.style.visibility = model === null ? 'hidden' : ''
    } else {
      this.canvas.hidden = model === null
    }
    if (model !== null && this.ctx !== null && this.image !== null && this.picture.paint(model, this.image.data)) {
      this.ctx.putImageData(this.image, 0, 0)
    }
  }
}
