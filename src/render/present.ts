import { ART_SCALE } from '../config'
import type { Bloom } from './bloom'
import type { CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'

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

export class Presenter {
  private readonly canvas: HTMLCanvasElement
  private readonly display: CanvasRenderingContext2D
  private readonly artCanvas: HTMLCanvasElement
  private readonly artContext: CanvasRenderingContext2D
  private readonly bloomCanvas: HTMLCanvasElement
  private readonly bloomContext: CanvasRenderingContext2D
  private readonly cloudCanvas: HTMLCanvasElement = document.createElement('canvas')
  private readonly cloudPlane: CloudPlane = { canvas: this.cloudCanvas, context: requireContext(this.cloudCanvas), image: null, source: null }
  private artImage: ImageData | null = null
  private bloomImage: ImageData | null = null

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.display = requireContext(canvas)
    this.artCanvas = document.createElement('canvas')
    this.artContext = requireContext(this.artCanvas)
    this.bloomCanvas = document.createElement('canvas')
    this.bloomContext = requireContext(this.bloomCanvas)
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

  present(fb: Framebuffer, bloom: Bloom, clouds: CloudLayer | null = null): void {
    const art = this.artFor(fb.width, fb.height)
    fb.toRGBA(art.data)
    this.artContext.putImageData(art, 0, 0)

    const ctx = this.display
    ctx.globalCompositeOperation = 'source-over'
    ctx.drawImage(this.artCanvas, 0, 0)

    if (clouds !== null && clouds.active) {
      this.drawClouds(clouds, fb.width, fb.height)
    }

    if (bloom.width === 0 || bloom.height === 0) {
      return
    }
    const glow = this.bloomFor(bloom.width, bloom.height)
    glow.data.set(bloom.rgba)
    this.bloomContext.putImageData(glow, 0, 0)

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.globalCompositeOperation = 'lighter'
    ctx.drawImage(this.bloomCanvas, 0, 0, bloom.width * bloom.factor, bloom.height * bloom.factor)
    ctx.globalCompositeOperation = 'source-over'
  }

  private drawClouds(clouds: CloudLayer, width: number, height: number): void {
    const plane = this.cloudPlane
    if (plane.source !== clouds.rgba || plane.image === null || plane.image.width !== clouds.width || plane.image.height !== clouds.height) {
      plane.canvas.width = clouds.width
      plane.canvas.height = clouds.height
      plane.image = new ImageData(clouds.rgba, clouds.width, clouds.height)
      plane.source = clouds.rgba
    }
    plane.context.putImageData(plane.image, 0, 0)
    const ctx = this.display
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.globalCompositeOperation = 'source-over'
    ctx.drawImage(plane.canvas, 0, 0, width, height)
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
