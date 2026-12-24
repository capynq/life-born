import { PALETTE_ABGR } from '../render/palette'
import { artCanvas } from './artUnit'
import { PORTRAIT_OF } from './civPortrait.constants'
import { element } from './dom'
import { frameAt } from './faces/faceLoop'
import { FACE_H, FACE_W, type FaceFrame } from './faces/faces.constants'
import { FaceStudio } from './faces/faceStudio'
import type { FaceLook } from './faces/kit'
import { reducedMotion } from './motion'

/* Puts a picture on the canvas, or clears it for null. */
export type FacePainter = (canvas: HTMLCanvasElement, picture: Uint8Array | null) => void

const paintFace: FacePainter = (canvas, picture) => {
  canvas.oncontextrestored = () => paintFace(canvas, picture)
  const ctx = canvas.getContext('2d')
  if (ctx === null) {
    return
  }
  if (picture === null) {
    ctx.clearRect(0, 0, FACE_W, FACE_H)
    return
  }
  const image = ctx.createImageData(FACE_W, FACE_H)
  const pixels = new Uint32Array(image.data.buffer)
  picture.forEach((ink, i) => {
    pixels[i] = PALETTE_ABGR[ink]
  })
  ctx.putImageData(image, 0, 0)
}

/* The living picture of a people in the card's head (LB-134). It has no clock of its own: the card calls `show` on every tick its Civilisation tab is open, and only then is anything drawn. The canvas is touched only when another picture is due. */
export class CivPortrait {
  readonly root: HTMLDivElement
  private readonly canvas: HTMLCanvasElement
  private civ = -1
  private label = ''
  private shown: Uint8Array | null = null
  private pausedAt: number | null = null
  private pausedFor = 0

  constructor(
    private readonly studio: FaceStudio = new FaceStudio(),
    private readonly paint: FacePainter = paintFace,
  ) {
    this.root = element('div', 'card-civ-frame')
    this.canvas = element('canvas', 'card-civ-face')
    artCanvas(this.canvas, FACE_W, FACE_H)
    this.canvas.setAttribute('role', 'img')
    this.root.append(this.canvas)
  }

  /* `look` is null until the page knows all a face hangs on; its place stays empty and kept meanwhile. */
  show(civ: number, name: string, look: FaceLook | null, now: number = performance.now(), paused = false): void {
    const time = this.loopTime(now, paused)
    const label = PORTRAIT_OF + name.replace(/^The /, 'the ')
    if (this.label !== label) {
      this.label = label
      this.canvas.setAttribute('aria-label', label)
    }
    const picture = look === null ? null : this.pictureOf(look, time, paused)
    if (picture !== null) {
      this.put(picture)
    } else if (civ !== this.civ) {
      this.put(null)
    }
    this.civ = civ
  }

  /* The loop's own time, which stands while the game is paused. */
  private loopTime(now: number, paused: boolean): number {
    if (paused) {
      this.pausedAt ??= now
      return this.pausedAt - this.pausedFor
    }
    if (this.pausedAt !== null) {
      this.pausedFor += now - this.pausedAt
      this.pausedAt = null
    }
    return now - this.pausedFor
  }

  /* Null while this look has no picture yet: a people whose look changes keeps the one it had until then. On pause the frame shown stays; a picture not of this look gives way to its resting one. */
  private pictureOf(look: FaceLook, time: number, paused: boolean): Uint8Array | null {
    const alive = !look.gone && !reducedMotion()
    const frames = this.studio.ask(look, alive && !paused)
    if (alive && paused && this.shown !== null && [...frames.values()].includes(this.shown)) {
      return this.shown
    }
    const frame: FaceFrame = alive && !paused ? frameAt(look.civ, time) : 'rest'
    return frames.get(frame) ?? frames.get('rest') ?? null
  }

  private put(picture: Uint8Array | null): void {
    if (picture !== this.shown) {
      this.shown = picture
      this.paint(this.canvas, picture)
    }
  }
}

