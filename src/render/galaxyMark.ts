import { CLOUD_FACTOR } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { MARK, MARK_OLD, MARK_YOUNG } from './galaxyBody.constants'
import { addBodyRow, fillBetween, type BodySink, type CellBox } from './galaxyBodyPlane'
import { BLUE, OLD_DEEP, OLD_PALE } from './galaxyForm.constants'
import { C } from './palette'
import { SCATTER, scatterTile, stepScatter } from './scatter'

/* Where the pixels of the dither lie, modulo its tile: about a lit form, and on the screen. */
interface Hold {
  id: number
  x: number
  y: number
}

/* The mark of a pointed or chosen galaxy while Nebulae are off and there is no soft layer to light it in: the same body, laid on the empty sky in scattered dim pixels, thinning out to nothing. */
export class LitMark implements BodySink {
  width = 0
  height = 0
  private light = new Float32Array(0)
  private tone = new Float32Array(0)
  /* How blue the light is, 0 to 1. */
  private blue = new Float32Array(0)
  private originX = 0
  private originY = 0
  /* The forms lit in the last draw and in this one. */
  private held: Hold[] = []
  private holds: Hold[] = []
  private laid = false
  /* The cells laid. */
  private readonly box: CellBox = { x0: 0, y0: 0, x1: 0, y1: 0 }

  begin(artWidth: number, artHeight: number): void {
    stepScatter(MARK.tileStep)
    const width = Math.ceil(artWidth / CLOUD_FACTOR)
    const height = Math.ceil(artHeight / CLOUD_FACTOR)
    if (width !== this.width || height !== this.height) {
      this.width = width
      this.height = height
      this.light = new Float32Array(3 * width * height)
      this.tone = new Float32Array(width * height)
      this.blue = new Float32Array(width * height)
    }
    this.clear()
  }

  clear(): void {
    this.holds = []
    if (this.laid) {
      const { x0, y0, x1, y1 } = this.around(1)
      for (let y = y0; y <= y1; y++) {
        this.light.fill(0, 3 * (y * this.width + x0), 3 * (y * this.width + x1 + 1))
      }
      this.laid = false
    }
  }

  /* The cells laid and some more on every side. */
  private around(more: number): CellBox {
    const { x0, y0, x1, y1 } = this.box
    return { x0: Math.max(0, x0 - more), y0: Math.max(0, y0 - more), x1: Math.min(this.width - 1, x1 + more), y1: Math.min(this.height - 1, y1 + more) }
  }

  /* A lit form and its middle: the pixels stay with it, so that they do not swim as the view moves. */
  holdTo(id: number, cx: number, cy: number): void {
    this.holds.push({ id, x: Math.round(cx), y: Math.round(cy) })
  }

  /* The pixels stay with the form lit the longest. Every other one remembers where they lay about it, so that nothing shifts when it is the one that is left. */
  private settle(): void {
    const old = this.held.find((h) => this.holds.some((n) => n.id === h.id))
    const at = this.holds.find((n) => n.id === old?.id) ?? this.holds[0]
    if (at !== undefined) {
      this.originX = at.x + (old?.x ?? 0)
      this.originY = at.y + (old?.y ?? 0)
    }
    const age = (id: number): number => {
      const k = this.held.findIndex((h) => h.id === id)
      return k < 0 ? this.held.length : k
    }
    const mask = SCATTER - 1
    this.held = this.holds.map(({ id, x, y }) => ({ id, x: (this.originX - x) & mask, y: (this.originY - y) & mask })).sort((a, b) => age(a.id) - age(b.id))
    this.holds = []
  }

  layBodyRow(y: number, from: number, count: number, row: Float32Array, tint: readonly number[]): void {
    addBodyRow(this.light, this.width, y, from, count, row, tint)
    const { box, laid } = this
    const to = from + 2 * (count - 1)
    box.x0 = laid ? Math.min(box.x0, from) : from
    box.x1 = laid ? Math.max(box.x1, to) : to
    box.y0 = laid ? Math.min(box.y0, y) : y
    box.y1 = laid ? Math.max(box.y1, y) : y
    this.laid = true
  }

  /* Lays the mark on what is still empty sky, so that nothing drawn is covered. Returns the pixels laid. */
  draw(fb: Framebuffer): number {
    this.settle()
    if (!this.laid) {
      return 0
    }
    const lit = this.around(1)
    fillBetween(this.light, this.width, this.height, lit)
    this.toTones(this.around(2))
    this.clear()
    /* A cell's light reaches half a cell past it. */
    const from = Math.max(0, (lit.x0 - 0.5) * CLOUD_FACTOR)
    const to = Math.min(fb.width, (lit.x1 + 1.5) * CLOUD_FACTOR)
    const last = Math.min(fb.height, (lit.y1 + 1.5) * CLOUD_FACTOR)
    let laid = 0
    for (let y = Math.max(0, (lit.y0 - 0.5) * CLOUD_FACTOR); y < last; y++) {
      laid += this.line(fb, y, from, to)
    }
    return laid
  }

  /* Light to the share of pixels laid, and to the share of those that are blue. */
  private toTones({ x0, y0, x1, y1 }: CellBox): void {
    const { light, tone, blue, width } = this
    for (let y = y0; y <= y1; y++) {
      for (let i = y * width + x0; i <= y * width + x1; i++) {
        const r = light[3 * i]
        const b = light[3 * i + 2]
        const most = Math.max(r, light[3 * i + 1], b)
        tone[i] = MARK.most * (1 - Math.exp(-MARK.gain * most))
        blue[i] = most <= 0 ? 0 : b / (r + b)
      }
    }
  }

  private line(fb: Framebuffer, y: number, from: number, to: number): number {
    const { tone, blue, width } = this
    const scatter = scatterTile()
    const mask = SCATTER - 1
    const down = ((y - this.originY) & mask) * SCATTER
    const { pixels } = fb
    const fy = (y + 0.5) / CLOUD_FACTOR - 0.5
    const j = Math.max(0, Math.min(this.height - 2, Math.floor(fy)))
    const v = Math.min(1, Math.max(0, fy - j))
    let laid = 0
    for (let x = from; x < to; x++) {
      const at = y * fb.width + x
      if (pixels[at] !== C.void) {
        continue
      }
      const fx = (x + 0.5) / CLOUD_FACTOR - 0.5
      const i = Math.max(0, Math.min(width - 2, Math.floor(fx)))
      const u = Math.min(1, Math.max(0, fx - i))
      const o = j * width + i
      const top = tone[o] + (tone[o + 1] - tone[o]) * u
      const low = tone[o + width] + (tone[o + width + 1] - tone[o + width]) * u
      const t = top + (low - top) * v
      const order = scatter[down + ((x - this.originX) & mask)]
      if (t > order) {
        pixels[at] = blue[o] * t > MARK.blueAt * t + (order - t / 2) * MARK.mingle ? MARK_YOUNG : MARK_OLD
        laid++
      }
    }
    return laid
  }
}

/* Each ink of a galaxy's paint a step up its own ramp, for old light pale or deep. */
const raisedOf = (old: readonly number[]): Uint8Array => {
  const out = Uint8Array.from({ length: 256 }, (_, ink) => ink)
  for (const ramp of [BLUE, old]) {
    ramp.forEach((ink, k) => {
      out[ink] = ramp[k + 1] ?? C.white
    })
  }
  return out
}
export const RAISED_PALE = raisedOf(OLD_PALE)
export const RAISED_DEEP = raisedOf(OLD_DEEP)
