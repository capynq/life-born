import { LOOK } from '../render/planetGeometry'
import { C, PALETTE_RGB, RAMP } from '../render/palette'
import type { PlanetClass } from '../systems/types'
import { artCanvas } from './artUnit'
import type { BandFacts, TempFacts } from './worldFacts'
import { tempSpot } from './worldFacts'

/* The World tab's small diagrams (LB-124 card, LB-127), drawn pixel by pixel in the scene's palette with its ordered dither and only when their facts change: the orbit strip (the star on the left, its hot side, the green habitable zone, the cold side past it, the frost line, and a mark for this world), the warmth bar (cold blue to hot red, with freezing and boiling marked) and the hand preview's small globe. */

export const BAND_W = 126
export const BAND_H = 11
export const TEMP_W = 60
export const TEMP_H = 7
export const SHIFT_W = 44
export const GLOBE_W = 15

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const FREEZE_K = 273.15
const BOIL_K = 373.15
/* The share of the warmth bar's pixels past the mark still drawn in its colour: the dim side, by the dither. */
const UNLIT = 0.25
const SKY: number = C.abyss
const MARK: number = C.white
const HOT: readonly number[] = [C.rust, C.maroon]
const COLD: readonly number[] = [C.oceanMid, C.oceanDeep, C.deep]
const WARMTH: readonly number[] = [C.oceanMid, C.teal, C.forest, C.grass, C.ochre, C.desert, C.ember, C.starRed]
const STAR: readonly number[] = RAMP.star.slice(1, 6)

function threshold(x: number, y: number): number {
  return (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16
}

/* A palette ramp at t in 0..1, two neighbours mixed by the ordered dither. */
export function dithered(ramp: readonly number[], t: number, x: number, y: number): number {
  const s = Math.min(1, Math.max(0, t)) * (ramp.length - 1)
  const i = Math.floor(s)
  return i >= ramp.length - 1 ? ramp[ramp.length - 1] : s - i > threshold(x, y) ? ramp[i + 1] : ramp[i]
}

class Pen {
  private readonly img: ImageData

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    readonly w: number,
    readonly h: number,
  ) {
    this.img = ctx.createImageData(w, h)
  }

  put(x: number, y: number, index: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) {
      return
    }
    const o = (y * this.w + x) * 4
    this.img.data[o] = PALETTE_RGB[index * 3]
    this.img.data[o + 1] = PALETTE_RGB[index * 3 + 1]
    this.img.data[o + 2] = PALETTE_RGB[index * 3 + 2]
    this.img.data[o + 3] = 255
  }

  clear(x: number, y: number): void {
    this.img.data[(y * this.w + x) * 4 + 3] = 0
  }

  done(): void {
    this.ctx.putImageData(this.img, 0, 0)
  }
}

function penOf(canvas: HTMLCanvasElement, w: number, h: number): Pen | null {
  artCanvas(canvas, w, h)
  const ctx = canvas.getContext('2d')
  return ctx === null ? null : new Pen(ctx, w, h)
}

function bandAt(x: number, y: number, f: BandFacts): number {
  const u = x / (BAND_W - 1)
  if (u < f.inner) {
    return dithered(HOT, f.inner > 0 ? u / f.inner : 0, x, y)
  }
  if (u <= f.outer) {
    return y === 1 ? C.grass : (x + y) % 2 === 0 ? C.forest : C.jungle
  }
  if (u < f.frost) {
    return dithered(COLD, (u - f.outer) / Math.max(1e-6, f.frost - f.outer), x, y)
  }
  return (x * 3 + y * 5) % 7 === 0 ? C.ice : C.oceanDeep
}

export function drawBand(canvas: HTMLCanvasElement, f: BandFacts): void {
  canvas.oncontextrestored = () => drawBand(canvas, f)
  const pen = penOf(canvas, BAND_W, BAND_H)
  if (pen === null) {
    return
  }
  const mid = Math.floor(BAND_H / 2)
  for (let y = 0; y < BAND_H; y++) {
    for (let x = 0; x < BAND_W; x++) {
      pen.put(x, y, y === 0 || y === BAND_H - 1 ? SKY : bandAt(x, y, f))
    }
  }
  const tone = Math.min(1, Math.max(0, f.tone))
  const reach = mid + 1
  for (let y = 0; y < BAND_H; y++) {
    const half = Math.sqrt(Math.max(0, reach * reach - (y - mid) ** 2))
    for (let x = 0; x < Math.round(half); x++) {
      const edge = x / Math.max(1, half)
      pen.put(x, y, edge > 0.75 ? dithered([STAR[Math.round(tone * (STAR.length - 1))], SKY], (edge - 0.75) * 4, x, y) : STAR[Math.round(tone * (STAR.length - 1))])
    }
  }
  const fx = Math.min(BAND_W - 1, Math.round(f.frost * (BAND_W - 1)))
  for (let y = 1; y < BAND_H - 1; y += 2) {
    pen.put(fx, y, C.ice)
  }
  const px = Math.min(BAND_W - 3, Math.max(reach + 2, Math.round(f.at * (BAND_W - 1))))
  for (let y = 0; y < BAND_H; y++) {
    pen.put(px, y, MARK)
  }
  const body = LOOK[f.cls]?.lit ?? MARK
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const ring = Math.max(Math.abs(dx), Math.abs(dy)) === 2
      if (ring && Math.abs(dx) === 2 && Math.abs(dy) === 2) {
        continue
      }
      pen.put(px + dx, mid + dy, ring ? MARK : body)
    }
  }
  pen.done()
}

function warmthBar(pen: Pen, spotOf: (x: number) => number, lit: (x: number) => boolean, marks: (x: number, y: number) => number | null): void {
  for (let y = 0; y < pen.h; y++) {
    for (let x = 0; x < pen.w; x++) {
      const inBar = y >= 1 && y <= pen.h - 2
      let c = SKY
      if (inBar) {
        const tone = dithered(WARMTH, spotOf(x), x, y)
        c = lit(x) || threshold(x, y) < UNLIT ? tone : SKY
      }
      const mark = marks(x, y)
      pen.put(x, y, mark ?? c)
    }
  }
  pen.done()
}

export function drawTemp(canvas: HTMLCanvasElement, f: TempFacts): void {
  canvas.oncontextrestored = () => drawTemp(canvas, f)
  const pen = penOf(canvas, TEMP_W, TEMP_H)
  if (pen === null) {
    return
  }
  const last = TEMP_W - 1
  const freeze = Math.round(tempSpot(FREEZE_K) * last)
  const boil = Math.round(tempSpot(BOIL_K) * last)
  const at = Math.round(f.at * last)
  const edge = (y: number): boolean => y === 0 || y === TEMP_H - 1
  warmthBar(
    pen,
    (x) => x / last,
    (x) => x <= at,
    (x, y) => (x === at || (Math.abs(x - at) === 1 && edge(y)) ? MARK : edge(y) && x === freeze ? C.cyan : edge(y) && x === boil ? C.ember : null),
  )
}

/* The warmth bar zoomed on one climate step, with where it is now (dim) and where the nudge takes it (bright): one step is less than a pixel of the card's bar, so the shift spans a third of this one. */
export function drawTempShift(canvas: HTMLCanvasElement, from: number, to: number): void {
  canvas.oncontextrestored = () => drawTempShift(canvas, from, to)
  const pen = penOf(canvas, SHIFT_W, TEMP_H)
  if (pen === null) {
    return
  }
  const last = SHIFT_W - 1
  const span = Math.max(Math.abs(to - from), 0.002)
  const lo = Math.min(from, to) - span
  const at = (spot: number): number => Math.round(((spot - lo) / (3 * span)) * last)
  const a = at(from)
  const b = at(to)
  const edge = (y: number): boolean => y === 0 || y === TEMP_H - 1
  warmthBar(
    pen,
    (x) => lo + (3 * span * x) / last,
    (x) => x <= b,
    (x, y) => (x === b || (Math.abs(x - b) === 1 && edge(y)) ? MARK : x === a && !edge(y) ? C.steel : null),
  )
}

/* A world's small disc in its class colours, lit from the left with a dithered terminator: the hand preview's before and after. A world that is gone is an empty dashed ring. */
export function drawGlobe(canvas: HTMLCanvasElement, cls: PlanetClass | null): void {
  canvas.oncontextrestored = () => drawGlobe(canvas, cls)
  const pen = penOf(canvas, GLOBE_W, GLOBE_W)
  if (pen === null) {
    return
  }
  const c = GLOBE_W / 2
  const r = c - 0.5
  const look = cls === null ? null : LOOK[cls]
  for (let y = 0; y < GLOBE_W; y++) {
    for (let x = 0; x < GLOBE_W; x++) {
      const dx = x + 0.5 - c
      const dy = y + 0.5 - c
      const d = Math.hypot(dx, dy)
      if (d > r) {
        pen.clear(x, y)
        continue
      }
      if (look === null) {
        if (d > r - 1 && Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * 12) % 2 === 0) {
          pen.put(x, y, C.slate)
        } else {
          pen.clear(x, y)
        }
        continue
      }
      const light = 0.5 - (dx + dy * 0.4) / (2 * r)
      const lit = light - 0.35 * (d / r) ** 4
      pen.put(x, y, dithered([SKY, look.shade, look.shade, look.lit], lit * 1.15, x, y))
    }
  }
  pen.done()
}
