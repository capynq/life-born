import { Kind } from '../../sim/bodies'
import type { Camera } from '../camera'
import type { Framebuffer } from '../framebuffer'
import { PALETTE_SIZE } from '../palette'
import type { BodyView } from '../view'
import { DIM, DIM_STEPS, GAS_KEPT, GLOW_KEPT, NEUTRON_KEEP_PX } from './glass.constants'
import { lightOf } from './glassInks'
import { ALWAYS, MOONLIGHT } from './stepBack.constants'

/* The art steps back behind the glass: it keeps its shapes and gives up its colour (moonlight), so the only colour on the map is a people's and that of the things kept: held stars, star swarms, neutron stars and the clouds of dead stars. Black holes and explosions are drawn after it. */

const tables: Uint8Array[] = []

function moonlight(step: number): Uint8Array {
  let table = tables[step]
  if (table === undefined) {
    table = Uint8Array.from({ length: 256 }, (_, i) => i)
    for (let ink = 0; ink < PALETTE_SIZE; ink++) {
      const light = (lightOf(ink) * step) / DIM_STEPS
      table[ink] = MOONLIGHT.reduce<number>((best, c) => (Math.abs(lightOf(c) - light) < Math.abs(lightOf(best) - light) ? c : best), MOONLIGHT[0])
    }
    tables[step] = table
  }
  return table
}

const pairs = new Uint16Array(65536)
let pairedStep = -1

/* The same table two pixels at a time, the first in the low byte; kept for one step. */
function moonlightPairs(step: number): Uint16Array {
  if (step !== pairedStep) {
    const table = moonlight(step)
    for (let i = 0; i < pairs.length; i++) {
      pairs[i] = table[i & 255] | (table[i >>> 8] << 8)
    }
    pairedStep = step
  }
  return pairs
}

/* A plane's whole groups of four pixels, for reading them at once. */
function foursOf(plane: Uint8Array): Uint32Array {
  return new Uint32Array(plane.buffer, plane.byteOffset, plane.length >>> 2)
}

/* How far the art has stepped back at a share of its light: 0 none, 1 as far as in a crowded galaxy, more while a people is chosen. */
const depth = (dim: number): number => (1 - dim) / (1 - DIM.crowded)

/* What is left then of the bloom and of the soft gas. */
export const glowKept = (dim: number): number => 1 - (1 - GLOW_KEPT) * depth(dim)
export const gasKept = (dim: number): number => 1 - (1 - GAS_KEPT) * depth(dim)

export class StepBack {
  /* 0: steps back; ALWAYS: kept; else the ink that is kept while it is still what shows there, plus one. */
  private keep = new Uint8Array(0)
  private before = new Uint8Array(0)
  private width = 0
  private height = 0
  private clouds = false

  begin(fb: Framebuffer): void {
    if (this.keep.length !== fb.pixels.length) {
      this.keep = new Uint8Array(fb.pixels.length)
      this.before = new Uint8Array(fb.pixels.length)
    }
    this.keep.fill(0)
    this.width = fb.width
    this.height = fb.height
    this.clouds = false
  }

  /* Draws the clouds of dead stars and keeps every pixel they wrote. */
  keepDrawn(fb: Framebuffer, draw: () => void): void {
    this.before.set(fb.pixels)
    draw()
    const { keep, before } = this
    const { pixels } = fb
    const now = foursOf(pixels)
    const was = foursOf(before)
    for (let f = 0; f < now.length; f++) {
      if (now[f] !== was[f]) {
        this.keepChanged(pixels, before, keep, f * 4, f * 4 + 4)
      }
    }
    this.keepChanged(pixels, before, keep, now.length * 4, pixels.length)
  }

  private keepChanged(pixels: Uint8Array, before: Uint8Array, keep: Uint8Array, from: number, to: number): void {
    for (let i = from; i < to; i++) {
      if (pixels[i] !== before[i]) {
        keep[i] = pixels[i] + 1
        this.clouds = true
      }
    }
  }

  /* The pixels no pane may cover, null when there are none. */
  get covered(): Uint8Array | null {
    return this.clouds ? this.keep : null
  }

  keepDisc(x: number, y: number, r: number): void {
    const { keep, width, height } = this
    const cx = Math.round(x)
    const cy = Math.round(y)
    const rr = r * r + 0.5
    const reach = Math.ceil(r)
    for (let py = Math.max(0, cy - reach); py <= Math.min(height - 1, cy + reach); py++) {
      const half = Math.floor(Math.sqrt(Math.max(0, rr - (py - cy) ** 2)))
      const from = Math.max(0, cx - half)
      const to = Math.min(width - 1, cx + half)
      if (from <= to) {
        keep.fill(ALWAYS, py * width + from, py * width + to + 1)
      }
    }
  }

  keepNeutronStars(view: BodyView, camera: Camera): void {
    for (let i = 0; i < view.count; i++) {
      if (view.kind[i] === Kind.NeutronStar) {
        this.keepDisc(camera.worldToScreenX(view.x[i]), camera.worldToScreenY(view.y[i]), NEUTRON_KEEP_PX)
      }
    }
  }

  apply(fb: Framebuffer, share: number): void {
    const step = Math.round(share * DIM_STEPS)
    if (step >= DIM_STEPS) {
      return
    }
    const table = moonlight(step)
    const both = moonlightPairs(step)
    const { keep } = this
    const { pixels } = fb
    const inked = foursOf(pixels)
    const kept = foursOf(keep)
    for (let f = 0; f < inked.length; f++) {
      if (kept[f] === 0) {
        const four = inked[f]
        inked[f] = both[four & 65535] | (both[four >>> 16] << 16)
      } else {
        this.stepPixels(pixels, table, f * 4, f * 4 + 4)
      }
    }
    this.stepPixels(pixels, table, inked.length * 4, pixels.length)
  }

  private stepPixels(pixels: Uint8Array, table: Uint8Array, from: number, to: number): void {
    const { keep } = this
    for (let i = from; i < to; i++) {
      const k = keep[i]
      const ink = pixels[i]
      if (k === 0 || (k !== ALWAYS && k !== ink + 1)) {
        pixels[i] = table[ink]
      }
    }
  }
}
