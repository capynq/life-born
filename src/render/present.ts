import { ART_SCALE } from '../config'
import type { Bloom } from './bloom'
import type { CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import type { FinaleGrade, Rgb } from '../app/finaleTiming'

const MAX_BLOOM_PASSES = 4

function requireContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Life-Born: 2D rendering context is unavailable')
  }
  return context
}

interface CloudPlane {
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
  image: ImageData | null
  source: Uint8ClampedArray<ArrayBuffer> | null
}

function makePlane(): CloudPlane {
  const canvas = document.createElement('canvas')
  return { canvas, context: requireContext(canvas), image: null, source: null }
}

function drawPlane(
  display: CanvasRenderingContext2D,
  plane: CloudPlane,
  rgba: Uint8ClampedArray<ArrayBuffer>,
  w: number,
  h: number,
  composite: GlobalCompositeOperation,
  width: number,
  height: number,
): void {
  if (plane.source !== rgba || plane.image === null || plane.image.width !== w || plane.image.height !== h) {
    plane.canvas.width = w
    plane.canvas.height = h
    plane.image = new ImageData(rgba, w, h)
    plane.source = rgba
  }
  plane.context.putImageData(plane.image, 0, 0)
  display.imageSmoothingEnabled = true
  display.imageSmoothingQuality = 'high'
  display.globalCompositeOperation = composite
  display.drawImage(plane.canvas, 0, 0, width, height)
}

export class Presenter {
  private readonly canvas: HTMLCanvasElement
  private readonly display: CanvasRenderingContext2D
  private readonly artCanvas: HTMLCanvasElement
  private readonly artContext: CanvasRenderingContext2D
  private readonly bloomCanvas: HTMLCanvasElement
  private readonly bloomContext: CanvasRenderingContext2D
  private readonly backdropPlane: CloudPlane = makePlane()
  private readonly emissionPlane: CloudPlane = makePlane()
  private readonly shadePlane: CloudPlane = makePlane()
  private readonly spotPlane: CloudPlane = makePlane()
  private artImage: ImageData | null = null
  private bloomImage: ImageData | null = null
  private lastFb: Framebuffer | null = null
  private lastBloom: Bloom | null = null

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.display = requireContext(canvas)
    this.artCanvas = document.createElement('canvas')
    this.artContext = requireContext(this.artCanvas)
    this.bloomCanvas = document.createElement('canvas')
    this.bloomContext = requireContext(this.bloomCanvas)
    /* A portrait or a row's globe is presented only when it changes, so a canvas given back is presented again here. */
    canvas.addEventListener('contextrestored', () => this.lastFb !== null && this.lastBloom !== null && this.present(this.lastFb, this.lastBloom))
  }

  resize(cssWidth: number, cssHeight: number): { artW: number; artH: number } {
    const artW = Math.ceil(cssWidth / ART_SCALE)
    const artH = Math.ceil(cssHeight / ART_SCALE)
    this.canvas.width = artW
    this.canvas.height = artH
    this.canvas.style.width = `${artW * ART_SCALE}px`
    this.canvas.style.height = `${artH * ART_SCALE}px`
    this.artFor(artW, artH)
    return { artW, artH }
  }

  /* `veil` scales the soft cloud planes (the civilisations view dims the gas). */
  present(fb: Framebuffer, bloom: Bloom, clouds: CloudLayer | null = null, grade: FinaleGrade | null = null, veil = 1): void {
    this.lastFb = fb
    this.lastBloom = bloom
    const art = this.artFor(fb.width, fb.height)
    fb.toRGBA(art.data)
    this.artContext.putImageData(art, 0, 0)

    const ctx = this.display
    ctx.globalCompositeOperation = 'source-over'
    ctx.drawImage(this.artCanvas, 0, 0)

    ctx.globalAlpha = veil
    if (clouds !== null && clouds.hasBackdrop) {
      drawPlane(this.display, this.backdropPlane, clouds.backdrop, clouds.width, clouds.height, 'screen', fb.width, fb.height)
    }
    if (clouds !== null && clouds.hasEmission) {
      drawPlane(this.display, this.emissionPlane, clouds.rgba, clouds.width, clouds.height, 'screen', fb.width, fb.height)
    }
    if (clouds !== null && clouds.hasSpot) {
      drawPlane(this.display, this.spotPlane, clouds.spot, clouds.spotWidth, clouds.spotHeight, 'screen', fb.width, fb.height)
    }
    if (clouds !== null && clouds.hasAbsorb) {
      drawPlane(this.display, this.shadePlane, clouds.shade, clouds.width, clouds.height, 'source-over', fb.width, fb.height)
    }
    ctx.globalAlpha = 1

    if (bloom.width !== 0 && bloom.height !== 0) {
      const glow = this.bloomFor(bloom.width, bloom.height)
      glow.data.set(bloom.rgba)
      this.bloomContext.putImageData(glow, 0, 0)

      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.globalCompositeOperation = 'lighter'
      this.drawBloom(bloom, grade?.glow ?? 1)
      ctx.globalCompositeOperation = 'source-over'
    }
    if (grade?.mult) {
      this.multiply(grade.mult)
    }
  }

  private drawBloom(bloom: Bloom, gain: number): void {
    const ctx = this.display
    const width = bloom.width * bloom.factor
    const height = bloom.height * bloom.factor
    if (gain <= 1) {
      ctx.drawImage(this.bloomCanvas, 0, 0, width, height)
      return
    }
    const passes = Math.min(MAX_BLOOM_PASSES, Math.ceil(gain))
    ctx.globalAlpha = Math.min(1, gain / passes)
    for (let pass = 0; pass < passes; pass++) {
      ctx.drawImage(this.bloomCanvas, 0, 0, width, height)
    }
    ctx.globalAlpha = 1
  }

  private multiply(rgb: Rgb): void {
    const ctx = this.display
    const [r, g, b] = rgb.map((c) => Math.round(255 * c))
    ctx.globalCompositeOperation = 'multiply'
    ctx.fillStyle = `rgb(${r},${g},${b})`
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.globalCompositeOperation = 'source-over'
  }

  private artFor(width: number, height: number): ImageData {
    if (this.artImage && this.artImage.width === width && this.artImage.height === height) {
      return this.artImage
    }
    this.artCanvas.width = width
    this.artCanvas.height = height
    this.artImage = this.artContext.createImageData(width, height)
    return this.artImage
  }

  private bloomFor(width: number, height: number): ImageData {
    if (this.bloomImage && this.bloomImage.width === width && this.bloomImage.height === height) {
      return this.bloomImage
    }
    this.bloomCanvas.width = width
    this.bloomCanvas.height = height
    this.bloomImage = this.bloomContext.createImageData(width, height)
    return this.bloomImage
  }
}
