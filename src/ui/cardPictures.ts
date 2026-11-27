import type { PlanetClass } from '../systems/types'
import type { BandFacts, TempFacts } from './worldFacts'
import { tempSpot } from './worldFacts'

/* The World tab's two small diagrams (LB-124 card), drawn pixel by pixel and only when their facts change: the orbit strip (the star on the left, its hot side, the green habitable zone, the cold side past it, the frost line, and a mark for this world) and the warmth bar (cold blue to hot red, with freezing and boiling marked). */

export const BAND_W = 80
export const BAND_H = 9
export const TEMP_W = 40
export const TEMP_H = 5

type Rgb = readonly [number, number, number]

const HOT_NEAR: Rgb = [122, 46, 30]
const HOT_FAR: Rgb = [92, 62, 34]
const ZONE: Rgb = [63, 125, 58]
const ZONE_TOP: Rgb = [111, 191, 90]
const COLD_NEAR: Rgb = [38, 70, 120]
const COLD_FAR: Rgb = [24, 34, 70]
const FROST: Rgb = [159, 224, 230]
const SKY: Rgb = [10, 13, 24]
const MARK: Rgb = [232, 244, 255]
const FREEZE_K = 273.15
const BOIL_K = 373.15

const CLASS_RGB: Partial<Record<PlanetClass, Rgb>> = {
  lava: [255, 122, 70],
  desert: [217, 180, 120],
  ocean: [90, 150, 255],
  temperate: [111, 200, 110],
  frozen: [210, 230, 240],
  'icy-ocean': [170, 220, 235],
  barren: [150, 145, 138],
  greenhouse: [235, 215, 150],
  'gas-giant': [214, 170, 120],
  'ice-giant': [140, 200, 230],
  'hot-jupiter': [240, 140, 90],
  'sub-neptune': [130, 170, 220],
  'super-earth': [170, 160, 130],
}

const TEMP_STOPS: readonly Rgb[] = [
  [47, 94, 168],
  [79, 143, 163],
  [111, 191, 90],
  [255, 210, 122],
  [224, 85, 62],
]

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/* A star's colour from its tone, red through yellow to blue-white. */
export function toneRgb(tone: number): Rgb {
  const t = Math.min(1, Math.max(0, tone))
  return t < 0.5 ? mix([255, 140, 90], [255, 228, 150], t * 2) : mix([255, 228, 150], [205, 222, 255], (t - 0.5) * 2)
}

class Pen {
  private readonly img: ImageData

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ) {
    this.img = ctx.createImageData(w, h)
  }

  put(x: number, y: number, c: Rgb): void {
    const o = (y * this.img.width + x) * 4
    this.img.data[o] = c[0]
    this.img.data[o + 1] = c[1]
    this.img.data[o + 2] = c[2]
    this.img.data[o + 3] = 255
  }

  done(): void {
    this.ctx.putImageData(this.img, 0, 0)
  }
}

function penOf(canvas: HTMLCanvasElement, w: number, h: number): Pen | null {
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  return ctx === null ? null : new Pen(ctx, w, h)
}

function bandColumn(x: number, y: number, f: BandFacts, w: number): Rgb {
  const u = x / (w - 1)
  const dither = (x + y) % 2 === 0
  if (u < f.inner) {
    return mix(HOT_NEAR, HOT_FAR, f.inner > 0 ? u / f.inner : 0)
  }
  if (u <= f.outer) {
    return y === 0 ? ZONE_TOP : dither ? ZONE : mix(ZONE, ZONE_TOP, 0.25)
  }
  if (u < f.frost) {
    return mix(COLD_NEAR, COLD_FAR, (u - f.outer) / Math.max(1e-6, f.frost - f.outer))
  }
  return (x * 3 + y * 5) % 7 === 0 ? FROST : COLD_FAR
}

export function drawBand(canvas: HTMLCanvasElement, f: BandFacts): void {
  const pen = penOf(canvas, BAND_W, BAND_H)
  if (pen === null) {
    return
  }
  const mid = Math.floor(BAND_H / 2)
  for (let y = 0; y < BAND_H; y++) {
    for (let x = 0; x < BAND_W; x++) {
      pen.put(x, y, y === 0 || y === BAND_H - 1 ? SKY : bandColumn(x, y, f, BAND_W))
    }
  }
  const star = toneRgb(f.tone)
  for (let y = 0; y < BAND_H; y++) {
    const half = Math.round(Math.sqrt(Math.max(0, 16 - (y - mid) ** 2)))
    for (let x = 0; x < half; x++) {
      pen.put(x, y, x === half - 1 ? mix(star, SKY, 0.4) : star)
    }
  }
  const fx = Math.round(f.frost * (BAND_W - 1))
  for (let y = 1; y < BAND_H - 1; y += 2) {
    pen.put(Math.min(BAND_W - 1, fx), y, FROST)
  }
  const px = Math.min(BAND_W - 2, Math.max(5, Math.round(f.at * (BAND_W - 1))))
  for (let y = 0; y < BAND_H; y++) {
    pen.put(px, y, MARK)
  }
  const body = CLASS_RGB[f.cls] ?? MARK
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      pen.put(px + dx, mid + dy, dx === 0 && dy === 0 ? body : MARK)
    }
  }
  pen.done()
}

function tempRgb(u: number): Rgb {
  const s = u * (TEMP_STOPS.length - 1)
  const k = Math.min(TEMP_STOPS.length - 2, Math.floor(s))
  return mix(TEMP_STOPS[k], TEMP_STOPS[k + 1], s - k)
}

export function drawTemp(canvas: HTMLCanvasElement, f: TempFacts): void {
  const pen = penOf(canvas, TEMP_W, TEMP_H)
  if (pen === null) {
    return
  }
  const freeze = Math.round(tempSpot(FREEZE_K) * (TEMP_W - 1))
  const boil = Math.round(tempSpot(BOIL_K) * (TEMP_W - 1))
  const at = Math.round(f.at * (TEMP_W - 1))
  for (let y = 0; y < TEMP_H; y++) {
    for (let x = 0; x < TEMP_W; x++) {
      const inBar = y >= 1 && y <= TEMP_H - 2
      let c: Rgb = inBar ? mix(tempRgb(x / (TEMP_W - 1)), SKY, 0.35) : SKY
      if ((x === freeze || x === boil) && (y === 0 || y === TEMP_H - 1)) {
        c = x === freeze ? TEMP_STOPS[1] : TEMP_STOPS[4]
      }
      if (inBar && x <= at) {
        c = tempRgb(x / (TEMP_W - 1))
      }
      if (x === at || (Math.abs(x - at) === 1 && (y === 0 || y === TEMP_H - 1))) {
        c = MARK
      }
      pen.put(x, y, c)
    }
  }
  pen.done()
}

export const GLOBE_W = 11

/* A world's small disc in its class colour, lit from the left: the hand preview's before and after. */
export function drawGlobe(canvas: HTMLCanvasElement, cls: PlanetClass | null): void {
  const pen = penOf(canvas, GLOBE_W, GLOBE_W)
  if (pen === null) {
    return
  }
  const body = cls === null ? MARK : (CLASS_RGB[cls] ?? MARK)
  const c = (GLOBE_W - 1) / 2
  for (let y = 0; y < GLOBE_W; y++) {
    for (let x = 0; x < GLOBE_W; x++) {
      const d = Math.hypot(x - c, y - c)
      const lit = 1 - Math.max(0, (x - c + (y - c) * 0.4) / c) * 0.55
      pen.put(x, y, d > c + 0.3 ? SKY : d > c - 0.6 ? mix(body, SKY, 0.45) : mix(SKY, body, lit))
    }
  }
  pen.done()
}

/* The warmth bar with the mark where it is now (dim) and where a nudge would take it (bright). */
export function drawTempShift(canvas: HTMLCanvasElement, from: number, to: number): void {
  const pen = penOf(canvas, TEMP_W, TEMP_H)
  if (pen === null) {
    return
  }
  /* One climate step moves the warmth by less than a pixel of the card's bar, so this bar is the card's scale zoomed on the step: the shift spans a third of it. */
  const span = Math.max(Math.abs(to - from), 0.002)
  const lo = Math.min(from, to) - span
  const at = (spot: number): number => Math.round(((spot - lo) / (3 * span)) * (TEMP_W - 1))
  const a = at(from)
  const b = at(to)
  const ghost = mix(MARK, SKY, 0.55)
  for (let y = 0; y < TEMP_H; y++) {
    for (let x = 0; x < TEMP_W; x++) {
      const inBar = y >= 1 && y <= TEMP_H - 2
      let c: Rgb = inBar ? mix(tempRgb(Math.min(1, Math.max(0, lo + (3 * span * x) / (TEMP_W - 1)))), SKY, x <= b ? 0 : 0.35) : SKY
      if (x === a) {
        c = ghost
      }
      if (x === b || (Math.abs(x - b) === 1 && (y === 0 || y === TEMP_H - 1))) {
        c = MARK
      }
      pen.put(x, y, c)
    }
  }
  pen.done()
}
