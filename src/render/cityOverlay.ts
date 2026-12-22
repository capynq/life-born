import { CITY_OVERLAY_STYLE } from './cityOverlay.constants'
import type { CloserFrame } from './closer/frame'

/* The surface level's picture (LB-133 step 5): the Closer renderer's city picture (sized to the view, closer/frame.ts) laid over the game canvas as part of the game picture, under the HUD and never taking the pointer (input stays on the canvas). A veil dims the globe behind it as the city comes in. Made on first use, so a game that never enters a city has none of it. */
export interface CityOverlayPose {
  scale: number
  left: number
  top: number
  image: number
  backdrop: number
}

export class CityOverlay {
  private readonly root: HTMLDivElement
  private readonly veil: HTMLDivElement
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private picture: ImageData
  private shown = false

  constructor(after: Element, f: CloserFrame) {
    this.root = document.createElement('div')
    this.root.style.cssText = CITY_OVERLAY_STYLE.root
    this.root.setAttribute('aria-hidden', 'true')
    this.veil = document.createElement('div')
    this.veil.style.cssText = CITY_OVERLAY_STYLE.veil
    this.canvas = document.createElement('canvas')
    this.canvas.style.cssText = CITY_OVERLAY_STYLE.canvas
    this.canvas.width = f.w
    this.canvas.height = f.h
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D
    this.picture = this.ctx.createImageData(f.w, f.h)
    this.root.append(this.veil, this.canvas)
    this.root.hidden = true
    after.after(this.root)
  }

  /* The image to resolve a picture of this size into. */
  imageFor(f: CloserFrame): ImageData {
    if (this.picture.width !== f.w || this.picture.height !== f.h) {
      this.canvas.width = f.w
      this.canvas.height = f.h
      this.picture = this.ctx.createImageData(f.w, f.h)
    }
    return this.picture
  }

  /* Puts the image (already resolved) on screen at the pose. */
  show(pose: CityOverlayPose): void {
    this.ctx.putImageData(this.picture, 0, 0)
    this.canvas.style.transform = `translate(${pose.left}px, ${pose.top}px) scale(${pose.scale})`
    this.canvas.style.opacity = String(pose.image)
    this.veil.style.opacity = String(pose.backdrop)
    if (!this.shown) {
      this.shown = true
      this.root.hidden = false
    }
  }

  hide(): void {
    if (this.shown) {
      this.shown = false
      this.root.hidden = true
    }
  }
}
