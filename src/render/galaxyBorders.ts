import type { Camera } from './camera'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { nearImage } from './period'
import { MIN_MEMBERS } from '../galaxies/cluster'
import { GalaxyFrame, type Anchor, type FrameBodies, type GalaxyTrack } from '../galaxies/membership'
import type { Galaxy } from '../galaxies/tracker'

export const R_MIN_PX = 6
export const OUTLINE_BINS = 32
export const OUTLINE_LEN = OUTLINE_BINS + 2
export const OUTLINE_PERCENTILE = 0.85
export const OUTLINE_PAD = 0.5
export const OUTLINE_FLOOR = 0.5
export const OUTLINE_CEIL = 3
export const APPEAR_MS = 400
export const DIM_STRENGTH = 0.4
export const RADIUS_EASE_MS = 500
export const CENTRE_EASE_MS = 250
export const MAX_REAL_STEP_MS = 100
const MIN_BIN_MEMBERS = 2
const TAU = Math.PI * 2
const BORDER_COLOUR = C.teal
const SELECTED_COLOUR = C.cyan

export interface BorderStat {
  uid: number
  members: number
  mapped: number
  weightSum: number
  radiusPx: number
  maxRadiusPx: number
  contours: number
  perimeterPx: number
  pixelsDrawn: number
  centreXPx: number
  centreYPx: number
  minXPx: number
  minYPx: number
  maxXPx: number
  maxYPx: number
}

interface Outline {
  shape: Float64Array
  bornMs: number
}

export function binAngle(bin: number): number {
  return ((bin + 0.5) / OUTLINE_BINS) * TAU - Math.PI
}

function fillGaps(out: Float64Array, fallback: number): void {
  let first = -1
  for (let b = 0; b < OUTLINE_BINS; b++) {
    if (!Number.isNaN(out[b])) {
      first = b
      break
    }
  }
  if (first < 0) {
    out.fill(fallback)
    return
  }
  let prev = first
  for (let step = 1; step <= OUTLINE_BINS; step++) {
    const b = (first + step) % OUTLINE_BINS
    if (Number.isNaN(out[b])) {
      continue
    }
    const len = ((b - prev + OUTLINE_BINS) % OUTLINE_BINS) || OUTLINE_BINS
    for (let g = 1; g < len; g++) {
      out[(prev + g) % OUTLINE_BINS] = out[prev] + ((out[b] - out[prev]) * g) / len
    }
    prev = b
  }
}

function radialLayout(px: ArrayLike<number>, py: ArrayLike<number>, n: number, cx: number, cy: number): { radii: Float64Array; bins: Int32Array } {
  const radii = new Float64Array(n)
  const bins = new Int32Array(n)
  for (let k = 0; k < n; k++) {
    const dx = px[k] - cx
    const dy = py[k] - cy
    radii[k] = Math.hypot(dx, dy)
    bins[k] = Math.min(OUTLINE_BINS - 1, Math.floor(((Math.atan2(dy, dx) + Math.PI) / TAU) * OUTLINE_BINS))
  }
  return { radii, bins }
}

function medianOf(values: Float64Array): number {
  return values.slice().sort()[values.length >> 1]
}

function trimmedCentre(px: ArrayLike<number>, py: ArrayLike<number>, n: number, cx: number, cy: number, hi: number): [number, number] {
  let sx = 0
  let sy = 0
  let count = 0
  for (let k = 0; k < n; k++) {
    if (Math.hypot(px[k] - cx, py[k] - cy) <= hi) {
      sx += px[k]
      sy += py[k]
      count++
    }
  }
  return count === 0 ? [cx, cy] : [sx / count, sy / count]
}

export function profileOf(
  px: ArrayLike<number>,
  py: ArrayLike<number>,
  n: number,
  cx0: number,
  cy0: number,
  linkWorld: number,
  out: Float64Array,
): void {
  const seedRef = Math.max(medianOf(radialLayout(px, py, n, cx0, cy0).radii), linkWorld)
  const [cx, cy] = trimmedCentre(px, py, n, cx0, cy0, OUTLINE_CEIL * seedRef)
  const { radii, bins } = radialLayout(px, py, n, cx, cy)
  const pad = OUTLINE_PAD * linkWorld
  const ref = Math.max(medianOf(radii), linkWorld)
  const hi = OUTLINE_CEIL * ref
  const lo = OUTLINE_FLOOR * ref
  const starts = new Int32Array(OUTLINE_BINS + 1)
  let kept = 0
  let sum = 0
  for (let k = 0; k < n; k++) {
    if (radii[k] <= hi) {
      starts[bins[k] + 1]++
      kept++
      sum += radii[k]
    }
  }
  for (let b = 0; b < OUTLINE_BINS; b++) {
    starts[b + 1] += starts[b]
  }
  const cursor = starts.slice(0, OUTLINE_BINS)
  const flat = new Float64Array(kept)
  for (let k = 0; k < n; k++) {
    if (radii[k] <= hi) {
      flat[cursor[bins[k]]++] = radii[k]
    }
  }
  for (let b = 0; b < OUTLINE_BINS; b++) {
    const start = starts[b]
    const count = starts[b + 1] - start
    if (count < MIN_BIN_MEMBERS) {
      out[b] = Number.NaN
      continue
    }
    const sorted = flat.subarray(start, start + count).sort()
    out[b] = sorted[Math.min(count - 1, Math.floor(OUTLINE_PERCENTILE * count))] + pad
  }
  fillGaps(out, sum / kept + pad)
  for (let b = 0; b < OUTLINE_BINS; b++) {
    out[b] = Math.min(hi, Math.max(lo, out[b]))
  }
  const src = out.slice(0, OUTLINE_BINS)
  for (let b = 0; b < OUTLINE_BINS; b++) {
    out[b] = 0.25 * src[(b + OUTLINE_BINS - 1) % OUTLINE_BINS] + 0.5 * src[b] + 0.25 * src[(b + 1) % OUTLINE_BINS]
  }
  out[OUTLINE_BINS] = cx
  out[OUTLINE_BINS + 1] = cy
}

function chaikin(src: Float64Array, n: number, dst: Float64Array): number {
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const px = src[2 * i]
    const py = src[2 * i + 1]
    const qx = src[2 * j]
    const qy = src[2 * j + 1]
    dst[4 * i] = 0.75 * px + 0.25 * qx
    dst[4 * i + 1] = 0.75 * py + 0.25 * qy
    dst[4 * i + 2] = 0.25 * px + 0.75 * qx
    dst[4 * i + 3] = 0.25 * py + 0.75 * qy
  }
  return 2 * n
}

function blockSolidAround(pixels: Uint8Array, w: number, bx: number, by: number, x: number, y: number, index: number): boolean {
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 2; i++) {
      const px = bx + i
      const py = by + j
      if (px === x && py === y) {
        continue
      }
      if (pixels[py * w + px] !== index) {
        return false
      }
    }
  }
  return true
}

function completesBlock(pixels: Uint8Array, w: number, h: number, x: number, y: number, index: number): boolean {
  for (let oy = -1; oy <= 0; oy++) {
    for (let ox = -1; ox <= 0; ox++) {
      const bx = x + ox
      const by = y + oy
      if (bx < 0 || by < 0 || bx + 1 >= w || by + 1 >= h) {
        continue
      }
      if (blockSolidAround(pixels, w, bx, by, x, y, index)) {
        return true
      }
    }
  }
  return false
}

function plotLine(
  fb: Framebuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  index: number,
  fade: number,
): number {
  let written = 0
  let x = Math.round(x0)
  let y = Math.round(y0)
  const tx = Math.round(x1)
  const ty = Math.round(y1)
  const dx = Math.abs(tx - x)
  const dy = -Math.abs(ty - y)
  const sx = x < tx ? 1 : -1
  const sy = y < ty ? 1 : -1
  const w = fb.width
  const h = fb.height
  const pixels = fb.pixels
  let err = dx + dy
  for (;;) {
    if (x >= 0 && y >= 0 && x < w && y < h && (fade >= 1 || fade > bayer(x, y))) {
      if (!completesBlock(pixels, w, h, x, y, index)) {
        pixels[y * w + x] = index
        written++
      }
    }
    if (x === tx && y === ty) {
      break
    }
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
  }
  return written
}

export class GalaxyBorders {
  private readonly frame = new GalaxyFrame()
  private readonly outlines = new Map<number, Outline>()
  private readonly target = new Float64Array(OUTLINE_LEN)
  private readonly ringA = new Float64Array(8 * OUTLINE_BINS)
  private readonly ringB = new Float64Array(8 * OUTLINE_BINS)
  private highlight: number | null = null
  private nowMs = 0
  private lastRealMs = Number.NaN
  private radiusAlpha = 0
  private centreAlpha = 0
  clockMs: () => number = () => performance.now()
  private readonly stats: BorderStat[] = []
  statsEnabled = false

  lastStats(): readonly BorderStat[] {
    return this.stats
  }

  update(view: FrameBodies, galaxies: readonly Galaxy[], linkWorld: number, nowMs: number, highlight: number | null, period = 0): void {
    this.frame.update(view, galaxies, nowMs, period)
    this.highlight = highlight
    this.nowMs = nowMs
    const realNow = this.clockMs()
    const realDt = Number.isNaN(this.lastRealMs) ? 0 : Math.min(MAX_REAL_STEP_MS, Math.max(0, realNow - this.lastRealMs))
    this.lastRealMs = realNow
    this.radiusAlpha = 1 - Math.exp(-realDt / RADIUS_EASE_MS)
    this.centreAlpha = 1 - Math.exp(-realDt / CENTRE_EASE_MS)
    const seen = new Set<number>()
    for (const track of this.frame.drawn) {
      seen.add(track.uid)
      this.ease(track, linkWorld, period)
    }
    for (const uid of this.outlines.keys()) {
      if (!seen.has(uid)) {
        this.outlines.delete(uid)
      }
    }
  }

  anchorOf(uid: number): Anchor | undefined {
    return this.frame.anchorOf(uid)
  }

  private ease(track: GalaxyTrack, linkWorld: number, period: number): void {
    profileOf(track.px, track.py, track.n, track.cx, track.cy, linkWorld, this.target)
    const current = this.outlines.get(track.uid)
    if (current === undefined) {
      this.outlines.set(track.uid, { shape: this.target.slice(), bornMs: this.nowMs })
      return
    }
    const shape = current.shape
    shape[OUTLINE_BINS] = nearImage(shape[OUTLINE_BINS], this.target[OUTLINE_BINS], period)
    shape[OUTLINE_BINS + 1] = nearImage(shape[OUTLINE_BINS + 1], this.target[OUTLINE_BINS + 1], period)
    for (let k = 0; k < OUTLINE_LEN; k++) {
      shape[k] += (this.target[k] - shape[k]) * (k < OUTLINE_BINS ? this.radiusAlpha : this.centreAlpha)
    }
  }

  private appearOf(outline: Outline): number {
    return Math.min(1, Math.max(0, (this.nowMs - outline.bornMs) / APPEAR_MS))
  }

  draw(fb: Framebuffer, camera: Camera, fade: number): void {
    this.stats.length = 0
    if (fade <= 0) {
      return
    }
    for (const track of this.frame.drawn) {
      const outline = this.outlines.get(track.uid)
      if (track.galaxyCount < MIN_MEMBERS || outline === undefined) {
        continue
      }
      this.drawOutline(fb, camera, track, outline, fade * this.appearOf(outline))
    }
  }

  private drawOutline(fb: Framebuffer, camera: Camera, track: GalaxyTrack, outline: Outline, fade: number): void {
    const shape = outline.shape
    const cx = camera.worldToScreenX(shape[OUTLINE_BINS])
    const cy = camera.worldToScreenY(shape[OUTLINE_BINS + 1])
    const ring = this.ringA
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    let radiusSum = 0
    let maxRadius = 0
    for (let b = 0; b < OUTLINE_BINS; b++) {
      const r = Math.max(R_MIN_PX, shape[b] * camera.zoom)
      const a = binAngle(b)
      const x = cx + Math.cos(a) * r
      const y = cy + Math.sin(a) * r
      ring[2 * b] = x
      ring[2 * b + 1] = y
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
      radiusSum += r
      maxRadius = Math.max(maxRadius, r)
    }
    const onScreen = !(maxX < 0 || minX > camera.viewW || maxY < 0 || minY > camera.viewH)
    let perimeter = 0
    let drawn = 0
    if (onScreen) {
      let n = chaikin(ring, OUTLINE_BINS, this.ringB)
      n = chaikin(this.ringB, n, this.ringA)
      const points = this.ringA
      const focused = track.uid === this.highlight
      const colour = focused ? SELECTED_COLOUR : BORDER_COLOUR
      const strength = focused ? fade : fade * DIM_STRENGTH
      for (let s = 0; s < n; s++) {
        const t = (s + 1) % n
        const x0 = points[2 * s]
        const y0 = points[2 * s + 1]
        const x1 = points[2 * t]
        const y1 = points[2 * t + 1]
        perimeter += Math.hypot(x1 - x0, y1 - y0)
        drawn += plotLine(fb, x0, y0, x1, y1, colour, strength)
      }
    }
    if (this.statsEnabled) {
      let weightSum = 0
      for (let k = 0; k < track.n; k++) {
        weightSum += track.pw[k]
      }
      this.stats.push({
        uid: track.uid,
        members: track.slots.size,
        mapped: track.n,
        weightSum,
        radiusPx: radiusSum / OUTLINE_BINS,
        maxRadiusPx: maxRadius,
        contours: onScreen ? 1 : 0,
        perimeterPx: perimeter,
        pixelsDrawn: drawn,
        centreXPx: cx,
        centreYPx: cy,
        minXPx: minX,
        minYPx: minY,
        maxXPx: maxX,
        maxYPx: maxY,
      })
    }
  }
}
